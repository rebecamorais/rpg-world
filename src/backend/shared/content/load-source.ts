import 'server-only';
import { type ZodType, z } from 'zod';

import { SOURCES, sourcesWith } from '@shared/content/source-manifest';

import { CONTENT_FILES } from './content-index.generated';

/** The content of one source for one type: rules data, English texts and translations by locale. */
export interface ContentSource<D, T, Tr, E extends string = string> {
  source: string;
  edition: E;
  data: D[];
  texts: Record<string, T>;
  translations: Record<string, Record<string, Tr>>;
}

/** The Zod schemas a content type validates its files with. */
export interface ContentSchemas<D, T, Tr> {
  data: ZodType<D>;
  text: ZodType<T>;
  translation: ZodType<Tr>;
}

/** Reads one source's files of a type from the generated index and validates them. */
export function loadSource<D, T, Tr, E extends string>(
  sourceId: string,
  type: string,
  schemas: ContentSchemas<D, T, Tr>,
  toEdition: (value: string) => E,
): ContentSource<D, T, Tr, E> {
  const manifest = SOURCES.find((candidate) => candidate.id === sourceId);
  if (!manifest) throw new Error(`Unknown content source "${sourceId}"`);
  const files = Object.hasOwn(CONTENT_FILES, sourceId) ? CONTENT_FILES[sourceId] : undefined;
  const file = files && Object.hasOwn(files, type) ? files[type] : undefined;
  if (!file) throw new Error(`Source "${sourceId}" has no content of type "${type}"`);

  const texts = z.record(z.string(), schemas.text);
  const translation = z.record(z.string(), schemas.translation);
  try {
    return {
      source: sourceId,
      edition: toEdition(manifest.edition),
      data: z.array(schemas.data).parse(file.data),
      texts: texts.parse(file.texts),
      translations: Object.fromEntries(
        Object.entries(file.translations).map(([locale, content]) => [
          locale,
          translation.parse(content),
        ]),
      ),
    };
  } catch (error) {
    throw new Error(
      `Invalid content in source "${sourceId}", type "${type}": ${
        error instanceof Error ? error.message : String(error)
      }`,
      { cause: error },
    );
  }
}

/** Every source that holds the type, in manifest order. */
export function loadSources<D, T, Tr, E extends string>(
  type: string,
  schemas: ContentSchemas<D, T, Tr>,
  toEdition: (value: string) => E,
): ContentSource<D, T, Tr, E>[] {
  return sourcesWith(type).map((manifest) => loadSource(manifest.id, type, schemas, toEdition));
}
