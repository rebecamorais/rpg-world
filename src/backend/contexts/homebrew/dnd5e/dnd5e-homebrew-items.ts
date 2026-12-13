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

  /** The author's edit reaches every sheet that uses the item (one version only, plan). */
  async update(ownerId: string, id: string, input: unknown): Promise<ItemDto> {
    const valid = homebrewItemInputSchema.parse(input);
    const entry = await this.repo.update(ownerId, id, toStored(valid));
    if (!entry || entry.system !== SYSTEM || entry.type !== 'item') {
      throw new HomebrewError(HomebrewErrorCodes.NOT_FOUND);
    }
    return toHomebrewItemDto(entry);
  }

  /** "Delete": the sheets that already use it keep it, it leaves the lists. */
  async archive(ownerId: string, id: string): Promise<void> {
    const entry = await this.repo.archive(ownerId, id);
    if (!entry) throw new HomebrewError(HomebrewErrorCodes.NOT_FOUND);
  }

  /** The homebrew items among `keys` the signed-in person can read; other keys are skipped. */
  async findByKeys(keys: string[]): Promise<ItemDto[]> {
    const ids = keys.map(parseHomebrewItemKey).filter((id): id is string => id !== null);
    if (ids.length === 0) return [];
    const entries = await this.repo.findByIds(ids);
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
    private readonly homebrew: Pick<HomebrewItems, 'findByKeys'>,
  ) {}

  async find(key: string): Promise<ItemDto | null> {
    if (!parseHomebrewItemKey(key)) return this.srd.find(key);
    const [item] = await this.homebrew.findByKeys([key]);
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
      own.length > 0 ? this.homebrew.findByKeys(own) : [],
    ]);
    const byKey = new Map([...srd, ...homebrew].map((item) => [item.key, item]));
    return keys.flatMap((key) => byKey.get(key) ?? []);
  }
}

/** The body of the item routes: the system's own schema (routes don't import the system). */
export { homebrewItemInputSchema };
