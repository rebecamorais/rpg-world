import { type ContentEntry, ContentStore } from '@backend/shared/content/content-store';
import type { ContentSource } from '@backend/shared/content/load-source';

import { conditionKey } from '@shared/content/content-key';
import type {
  ConditionData,
  ConditionText,
  ConditionTranslation,
} from '@shared/systems/dnd5e/content/condition.schema';
import type { Edition } from '@shared/systems/dnd5e/content/editions';

import type { ConditionCatalog, ConditionDto } from '../domain/condition.repo';

export type ConditionSource = ContentSource<
  ConditionData,
  ConditionText,
  ConditionTranslation,
  Edition
>;

type ConditionEntry = ContentEntry<ConditionData, ConditionText, ConditionTranslation, Edition>;

/** Official conditions, read from the content files and kept in memory. */
export class FileConditionCatalog implements ConditionCatalog {
  private readonly store: ContentStore<ConditionData, ConditionText, ConditionTranslation, Edition>;

  constructor(sources: ConditionSource[]) {
    this.store = new ContentStore(sources, conditionKey);
  }

  list(requestedLocale?: string): ConditionDto[] {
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

  find(key: string): ConditionDto | null {
    const entry = this.store.get(key);
    return entry ? this.toDto(entry, ContentStore.FALLBACK_LOCALE) : null;
  }

  private toDto(entry: ConditionEntry, locale: string): ConditionDto {
    const translation = this.store.translation(entry, locale);
    const translated = Object.entries(translation ?? {}).filter(([, value]) => value);
    const text: ConditionText = { ...entry.text, ...Object.fromEntries(translated) };
    return {
      key: entry.key,
      id: entry.data.id,
      edition: entry.edition,
      name: text.name,
      description: text.description,
      maxLevel: entry.data.maxLevel ?? null,
      untranslated: locale !== ContentStore.FALLBACK_LOCALE && !translation?.description,
    };
  }
}
