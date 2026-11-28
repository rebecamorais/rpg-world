import type { ContentSource } from './load-source';

/** One content item with its source, rules data, English text and translations by locale. */
export interface ContentEntry<D, T, Tr, E extends string> {
  key: string;
  source: string;
  edition: E;
  data: D;
  text: T;
  translations: Record<string, Tr | undefined>;
}

/** Entries of one content type, indexed by key, with locale resolution. */
export class ContentStore<D extends { id: string }, T, Tr, E extends string> {
  static readonly FALLBACK_LOCALE = 'en';

  readonly entries: readonly ContentEntry<D, T, Tr, E>[];
  private readonly byKey: Map<string, ContentEntry<D, T, Tr, E>>;
  private readonly locales: Set<string>;

  constructor(
    sources: ContentSource<D, T, Tr, E>[],
    keyOf: (source: string, id: string) => string,
  ) {
    this.entries = sources.flatMap(({ source, edition, data, texts, translations }) =>
      data.map((item) => ({
        key: keyOf(source, item.id),
        source,
        edition,
        data: item,
        text: texts[item.id],
        translations: Object.fromEntries(
          Object.entries(translations).map(([locale, byId]) => [locale, byId[item.id]]),
        ),
      })),
    );
    this.byKey = new Map(this.entries.map((entry) => [entry.key, entry]));
    this.locales = new Set([
      ContentStore.FALLBACK_LOCALE,
      ...sources.flatMap(({ translations }) => Object.keys(translations)),
    ]);
  }

  get(key: string): ContentEntry<D, T, Tr, E> | undefined {
    return this.byKey.get(key);
  }

  /** A locale some source has; anything else reads as English. */
  resolveLocale(locale: string | undefined): string {
    return locale && this.locales.has(locale) ? locale : ContentStore.FALLBACK_LOCALE;
  }

  translation(entry: ContentEntry<D, T, Tr, E>, locale: string): Tr | undefined {
    if (locale === ContentStore.FALLBACK_LOCALE) return undefined;
    return Object.hasOwn(entry.translations, locale) ? entry.translations[locale] : undefined;
  }
}
