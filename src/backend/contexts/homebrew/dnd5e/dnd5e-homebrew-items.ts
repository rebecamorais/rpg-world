import { z } from 'zod';

import type { ItemCatalog, ItemDto } from '@backend/contexts/items/domain/item.repo';

import { editionSource } from '@shared/systems/dnd5e/content/editions';
import {
  type HomebrewItemInput,
  homebrewItemInputSchema,
  homebrewItemKey,
  parseHomebrewItemKey,
} from '@shared/systems/dnd5e/homebrew/homebrew-item';
import { toDbSystem } from '@shared/systems/registry';

import { HomebrewError, HomebrewErrorCodes } from '../domain/HomebrewError';
import type { HomebrewEntry, HomebrewEntryRepo } from '../domain/homebrew-entry.repo';

/*
 * Homebrew items of D&D 5e (docs/plans/homebrew-gap-analysis.md, the first slice): the person's
 * own weapons and gear, kept in `homebrew_entries` and served in the same shape as an SRD item, so
 * the backpack, the Battle and the rolls don't care where an item came from.
 */

const SYSTEM = toDbSystem('dnd5e');

/** What `data` holds: the input without the name, which has its own column. */
type StoredItem = Omit<HomebrewItemInput, 'name'>;

/**
 * The entry as an item. Stored data that no longer passes the schema (a rule tightened later) is
 * still shown, as a plain item without the weapon part, rather than breaking the sheet.
 */
export function toHomebrewItemDto(entry: HomebrewEntry): ItemDto {
  const parsed = homebrewItemInputSchema.safeParse({
    ...(entry.data as object),
    name: entry.name,
  });
  const item: Partial<HomebrewItemInput> = parsed.success
    ? parsed.data
    : { edition: (entry.data as { edition?: '2014' | '2024' })?.edition, category: 'gear' };
  const weapon = item.weapon;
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
    strength: null,
    stealthDisadvantage: false,
    ac: null,
    damage: weapon ? { ...weapon.damage } : null,
    versatile: weapon?.versatile ?? null,
    properties: weapon ? [...weapon.properties] : [],
    range: weapon?.range ?? null,
    magic: false,
    untranslated: false,
    homebrew: {
      updatedAt: entry.updatedAt,
      archived: entry.archivedAt !== null,
      rulesSource: editionSource(edition),
      ...(!parsed.success && { invalid: true as const }),
    },
    ...(weapon && { weaponCategory: weapon.weaponCategory }),
  };
}

function toStored(input: HomebrewItemInput): { name: string; data: StoredItem } {
  const { name, ...data } = input;
  return { name, data };
}

export class HomebrewItems {
  constructor(private readonly repo: HomebrewEntryRepo) {}

  /** The person's items, newest change first; the archived ones only when asked. */
  async list(ownerId: string, includeArchived = false): Promise<ItemDto[]> {
    const entries = await this.repo.listOwn(ownerId, SYSTEM, 'item', { includeArchived });
    return entries.map(toHomebrewItemDto);
  }

  async create(ownerId: string, input: unknown): Promise<ItemDto> {
    const valid = homebrewItemInputSchema.parse(input);
    const entry = await this.repo.create(ownerId, {
      system: SYSTEM,
      type: 'item',
      ...toStored(valid),
    });
    return toHomebrewItemDto(entry);
  }

  /**
   * The author's edit reaches every sheet that uses the item (one version only, plan). With
   * `updatedAt` (the version the form loaded), an entry changed since is not overwritten.
   */
  async update(ownerId: string, id: string, input: unknown): Promise<ItemDto> {
    const { updatedAt, ...item } = homebrewItemUpdateSchema.parse(input);
    const entry = await this.repo.update(ownerId, id, toStored(item), updatedAt);
    if (entry && entry.system === SYSTEM && entry.type === 'item') return toHomebrewItemDto(entry);
    const [current] = updatedAt ? await this.repo.findByIds([id]) : [];
    const stale = current && current.ownerId === ownerId && current.archivedAt === null;
    throw new HomebrewError(stale ? HomebrewErrorCodes.STALE : HomebrewErrorCodes.NOT_FOUND);
  }

  /** "Delete": the sheets that already use it keep it, it leaves the lists. */
  async archive(ownerId: string, id: string): Promise<void> {
    const entry = await this.repo.archive(ownerId, id);
    if (!entry) throw new HomebrewError(HomebrewErrorCodes.NOT_FOUND);
  }

  /** The homebrew items among `keys` in the signed-in person's library; other keys are skipped. */
  async findByKeys(keys: string[]): Promise<ItemDto[]> {
    return this.resolve(keys, (ids) => this.repo.findByIds(ids));
  }

  /** The homebrew items among `keys` that a sheet the person may read carries. */
  async findOnCharacter(characterId: string, keys: string[]): Promise<ItemDto[]> {
    return this.resolve(keys, (ids) => this.repo.findOnCharacter(characterId, ids));
  }

  private async resolve(
    keys: string[],
    read: (ids: string[]) => Promise<HomebrewEntry[]>,
  ): Promise<ItemDto[]> {
    const ids = keys.map(parseHomebrewItemKey).filter((id): id is string => id !== null);
    if (ids.length === 0) return [];
    const entries = await read(ids);
    const byId = new Map(
      entries
        .filter((entry) => entry.system === SYSTEM && entry.type === 'item')
        .map((entry) => [entry.id, toHomebrewItemDto(entry)]),
    );
    return ids.flatMap((id) => byId.get(id) ?? []);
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

/** An edit's body: the item, and the `updatedAt` of the version the form loaded. */
export const homebrewItemUpdateSchema = homebrewItemInputSchema.extend({
  updatedAt: z.string().min(1).max(40).optional(),
});

/**
 * The edit route's body: there the version is required, so no request (an old tab, a script)
 * overwrites a newer edit without the check (review of 13/12, B9).
 */
export const homebrewItemUpdateRouteSchema = homebrewItemInputSchema.extend({
  updatedAt: z.string().min(1).max(40),
});
