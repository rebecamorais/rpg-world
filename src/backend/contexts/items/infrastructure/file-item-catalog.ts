import { type ContentEntry, ContentStore } from '@backend/shared/content/content-store';
import type { ContentSource } from '@backend/shared/content/load-source';

import { itemKey } from '@shared/content/content-key';
import { acceptsArmorBase, armorBonusOf, armorTypeOf } from '@shared/systems/dnd5e/armor-bases';
import type { Edition } from '@shared/systems/dnd5e/content/editions';
import type {
  ItemData,
  ItemText,
  ItemTranslation,
} from '@shared/systems/dnd5e/content/item.schema';

import type { ItemCatalog, ItemDto } from '../domain/item.repo';

export type ItemSource = ContentSource<ItemData, ItemText, ItemTranslation, Edition>;

type ItemEntry = ContentEntry<ItemData, ItemText, ItemTranslation, Edition>;

/** Official common items, read from the content files and kept in memory. */
export class FileItemCatalog implements ItemCatalog {
  private readonly store: ContentStore<ItemData, ItemText, ItemTranslation, Edition>;

  /** The armors each generic magic armor can be made of (same book), by its key. */
  private readonly armorBases: ReadonlyMap<string, readonly ItemEntry[]>;

  /**
   * The Shield of each book: a generic magic shield ("+1 Shield", "Shield, +1") has no number of its
   * own and is that shield, plus its bonus (5.1 p. 242, 5.2.1 p. 243).
   */
  private readonly commonShields: ReadonlyMap<string, number>;

  constructor(sources: ItemSource[]) {
    this.store = new ContentStore(sources, itemKey);
    this.commonShields = new Map(
      this.store.entries.flatMap(({ source, data }) =>
        data.category === 'shield' && !data.rarity && !data.appliesTo && data.ac
          ? [[source, data.ac] as const]
          : [],
      ),
    );
    this.armorBases = new Map(
      this.store.entries.flatMap((variant) => {
        if (variant.data.category !== 'armor' || variant.data.appliesTo?.kind !== 'armor') {
          return [];
        }
        const bases = this.store.entries.filter(
          (base) => base.source === variant.source && acceptsArmorBase(variant.data, base.data),
        );
        return [[variant.key, bases] as const];
      }),
    );
  }

  list(requestedLocale?: string): ItemDto[] {
    const locale = this.store.resolveLocale(requestedLocale);
    return this.store.entries
      .map((entry) => this.toDto(entry, locale))
      .sort(
        (a, b) =>
          a.edition.localeCompare(b.edition) ||
          a.name.localeCompare(b.name, locale) ||
          a.key.localeCompare(b.key),
      );
  }

  find(key: string): ItemDto | null {
    const entry = this.store.get(key);
    return entry ? this.toDto(entry, ContentStore.FALLBACK_LOCALE) : null;
  }

  findByKeys(keys: string[], requestedLocale?: string): ItemDto[] {
    const locale = this.store.resolveLocale(requestedLocale);
    return keys.flatMap((key) => {
      const entry = this.store.get(key);
      return entry ? [this.toDto(entry, locale)] : [];
    });
  }

  private toDto(entry: ItemEntry, locale: string): ItemDto {
    const { data, text } = entry;
    const translation = this.store.translation(entry, locale);
    const armorType = armorTypeOf(data);
    const acBonus = armorBonusOf(data);
    const bases = this.armorBases.get(entry.key);
    const description = translation?.description || text.description || null;
    return {
      key: entry.key,
      id: data.id,
      edition: entry.edition,
      category: data.category,
      name: translation?.name || text.name,
      description,
      value: data.value ?? null,
      weight: data.weight ?? null,
      strength: data.strength ?? null,
      stealthDisadvantage: data.stealthDisadvantage ?? false,
      ac:
        data.ac ??
        (data.category === 'shield' && data.appliesTo?.kind === 'shield'
          ? (this.commonShields.get(entry.source) ?? null)
          : null),
      damage: data.damage ?? null,
      versatile: data.versatile ?? null,
      properties: data.properties ?? [],
      range: data.range ?? null,
      ...(armorType && { armorType }),
      ...(acBonus && { acBonus }),
      ...(bases && { armorBase: { options: bases.map(({ key }) => key) } }),
      magic: data.rarity !== undefined,
      ...(data.attunement && { attunement: data.attunement }),
      ...(data.weaponBonus && { weaponBonus: data.weaponBonus }),
      untranslated:
        locale !== ContentStore.FALLBACK_LOCALE &&
        (!translation?.name || (!!text.description && !translation.description)),
    };
  }
}
