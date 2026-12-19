import { type ContentEntry, ContentStore } from '@backend/shared/content/content-store';
import type { ContentSource } from '@backend/shared/content/load-source';

import { itemKey } from '@shared/content/content-key';
import { armorTypeOf } from '@shared/systems/dnd5e/armor-bases';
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

  constructor(sources: ItemSource[]) {
    this.store = new ContentStore(sources, itemKey);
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
      ac: data.ac ?? null,
      damage: data.damage ?? null,
      versatile: data.versatile ?? null,
      properties: data.properties ?? [],
      range: data.range ?? null,
      ...(armorType && { armorType }),
      magic: data.rarity !== undefined,
      ...(data.attunement && { attunement: data.attunement }),
      ...(data.weaponBonus && { weaponBonus: data.weaponBonus }),
      untranslated:
        locale !== ContentStore.FALLBACK_LOCALE &&
        (!translation?.name || (!!text.description && !translation.description)),
    };
  }
}
