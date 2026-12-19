import { z } from 'zod';

import type { ItemCatalog, ItemDto } from '@backend/contexts/items/domain/item.repo';

import { editionSource } from '@shared/systems/dnd5e/content/editions';
import {
  type HomebrewItemInput,
  homebrewItemInputSchema,
  homebrewItemKey,
  homebrewItemStoredSchema,
  isArmorCategory,
  parseHomebrewItemKey,
  salvageHomebrewItem,
} from '@shared/systems/dnd5e/homebrew/homebrew-item';
import { toDbSystem } from '@shared/systems/registry';

import { type HomebrewKind, HomebrewLibrary } from '../application/homebrew-library';
import { HomebrewError, HomebrewErrorCodes } from '../domain/HomebrewError';
import type { HomebrewEntry, HomebrewEntryRepo } from '../domain/homebrew-entry.repo';

/*
 * Homebrew items of D&D 5e (docs/plans/homebrew-gap-analysis.md, the first slice): the person's
 * own weapons, armor and gear, kept in `homebrew_entries` and served in the same shape as an SRD item, so
 * the backpack, the Battle and the rolls don't care where an item came from.
 */

const SYSTEM = toDbSystem('dnd5e');

/**
 * The entry as an item. Stored data that fails the schema (a write that skipped the app) is still
 * shown, with the fields that can be read, rather than breaking the sheet; marked `invalid`, so
 * nothing rolls from it.
 */
export function toHomebrewItemDto(entry: HomebrewEntry): ItemDto {
  const raw = { ...(entry.data as object), name: entry.name };
  const parsed = homebrewItemStoredSchema.safeParse(raw);
  const item = parsed.success ? parsed.data : salvageHomebrewItem(raw);
  const { weapon, armor, shield } = item;
  const armorType = item.category === 'shield' ? 'shield' : armor?.type;
  const magicBonus = (armor ?? shield)?.magicBonus;
  const edition = item.edition === '2014' ? '2014' : '2024';
  return {
    key: homebrewItemKey(entry.id),
    id: entry.id,
    edition,
    category: item.category ?? 'gear',
    name: entry.name,
    description: item.description || null,
    value: null,
    weight: item.weight ?? null,
    strength: armor?.strength ?? null,
    stealthDisadvantage: armor?.stealthDisadvantage ?? false,
    ac: armor?.ac ?? shield?.bonus ?? null,
    damage: weapon?.damage ? { ...weapon.damage } : null,
    versatile: weapon?.versatile ?? null,
    properties: [...(weapon?.properties ?? [])],
    range: weapon?.range ?? null,
    magic: false,
    untranslated: false,
    homebrew: {
      updatedAt: entry.updatedAt,
      archived: entry.archivedAt !== null,
      rulesSource: editionSource(edition),
      ...(!parsed.success && { invalid: true as const }),
    },
    ...(weapon?.weaponCategory && { weaponCategory: weapon.weaponCategory }),
    ...(weapon?.weaponKind && { weaponKind: weapon.weaponKind }),
    ...(armorType && { armorType }),
    ...(magicBonus && { acBonus: { value: magicBonus } }),
  };
}

/**
 * The version check the database makes: the same instant, however it is written (`Z` or `+00:00`,
 * with or without milliseconds), so a formatting difference is never a conflict.
 */
const sameInstant = (loaded: unknown, saved: string) =>
  typeof loaded === 'string' && Date.parse(loaded) === Date.parse(saved);

/** D&D 5e items, for the shared homebrew library. */
const ITEM_KIND: HomebrewKind<HomebrewItemInput, ItemDto> = {
  system: SYSTEM,
  type: 'item',
  input: homebrewItemInputSchema,
  parseKey: parseHomebrewItemKey,
  toDto: toHomebrewItemDto,
};

/** The person's homebrew items: create, edit (with the version it loaded), archive, read by key. */
export class HomebrewItems extends HomebrewLibrary<HomebrewItemInput, ItemDto> {
  constructor(repo: HomebrewEntryRepo) {
    super(repo, ITEM_KIND);
  }

  /**
   * What a tab opened before a field existed sends must not undo it. An old version is refused
   * first, as stale: the contradiction would be with an edit the person hasn't seen.
   *
   * - Melee or ranged: the saved one stays, or a dart would turn into a melee weapon with nobody
   *   choosing so. Properties that don't fit the saved one are then refused, like any other
   *   contradiction.
   * - Armor: that tab shows an armor as gear and would save it without its numbers. An armor or
   *   shield only turns into the other, so that save is refused; the form of today doesn't offer it.
   */
  async update(ownerId: string, id: string, input: unknown): Promise<ItemDto> {
    const { category, weapon, updatedAt } = (input ?? {}) as Record<string, unknown>;
    if (isArmorCategory(String(category))) return super.update(ownerId, id, input);

    const saved = await this.findEditable(ownerId, id);
    if (saved && updatedAt !== undefined && !sameInstant(updatedAt, saved.updatedAt)) {
      throw new HomebrewError(HomebrewErrorCodes.STALE);
    }
    const now = saved && toHomebrewItemDto(saved);
    if (now && isArmorCategory(now.category)) {
      throw new HomebrewError(HomebrewErrorCodes.ARMOR_CATEGORY);
    }
    if (typeof weapon !== 'object' || !weapon || 'weaponKind' in weapon) {
      return super.update(ownerId, id, input);
    }
    const weaponKind = now?.weaponKind;
    return super.update(ownerId, id, {
      ...(input as object),
      weapon: { ...weapon, ...(weaponKind && { weaponKind }) },
    });
  }
}

/**
 * The SRD catalog and the person's homebrew as one lookup, for the backpack: a homebrew key is read
 * through RLS (only what the signed-in person may see), any other key from the files.
 */
export class ItemsWithHomebrew {
  constructor(
    private readonly srd: Pick<ItemCatalog, 'find' | 'findByKeys'>,
    private readonly homebrew: Pick<HomebrewItems, 'findByKeys' | 'findOnCharacter'>,
    /** Set: the homebrew is the one this character's sheet carries, not the person's library. */
    private readonly characterId?: string,
  ) {}

  onCharacter(characterId: string): ItemsWithHomebrew {
    return new ItemsWithHomebrew(this.srd, this.homebrew, characterId);
  }

  private own(keys: string[]): Promise<ItemDto[]> {
    return this.characterId
      ? this.homebrew.findOnCharacter(this.characterId, keys)
      : this.homebrew.findByKeys(keys);
  }

  async find(key: string): Promise<ItemDto | null> {
    if (!parseHomebrewItemKey(key)) return this.srd.find(key);
    const [item] = await this.own([key]);
    return item ?? null;
  }

  /** The known items, in the order of `keys`; unknown keys are skipped. */
  async findByKeys(keys: string[], locale?: string): Promise<ItemDto[]> {
    const own = keys.filter((key) => parseHomebrewItemKey(key));
    const [srd, homebrew] = await Promise.all([
      this.srd.findByKeys(
        keys.filter((key) => !parseHomebrewItemKey(key)),
        locale,
      ),
      own.length > 0 ? this.own(own) : [],
    ]);
    const byKey = new Map([...srd, ...homebrew].map((item) => [item.key, item]));
    return keys.flatMap((key) => byKey.get(key) ?? []);
  }
}

/** The body of the item routes: the system's own schema (routes don't import the system). */
export { homebrewItemInputSchema };

/**
 * The edit route's body: there the version is required, so no request (an old tab, a script)
 * overwrites a newer edit without the check (review of 13/12, B9).
 */
export const homebrewItemUpdateRouteSchema = homebrewItemInputSchema.extend({
  // A timestamp, as the database sent it: compared there as one, so anything else is a 400
  updatedAt: z.iso.datetime({ offset: true }),
});
