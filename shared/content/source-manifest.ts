import { z } from 'zod';

import providersJson from '../../content/dnd5e/providers.json';
import srd51Json from '../../content/dnd5e/srd-5.1/source.json';
import srd52Json from '../../content/dnd5e/srd-5.2/source.json';

/** A legal attribution sentence, reproduced exactly; `links` swaps an address of the text for another href. */
const attributionSchema = z.object({
  text: z.string().min(1),
  links: z.record(z.string(), z.string()).optional(),
});

/** Who supplied the content of a locale for some types; `en` covers the data files and `i18n/en`. */
const creditSchema = z.object({
  provider: z.string().min(1),
  locale: z.string().min(1),
  types: z.array(z.string().min(1)).min(1),
  note: z.string().optional(),
});

export const sourceManifestSchema = z.object({
  id: z.string().min(1),
  system: z.string().min(1),
  title: z.string().min(1),
  edition: z.string().min(1),
  revision: z.string().min(1),
  license: z.string().min(1),
  attributions: z.record(z.string(), attributionSchema),
  adapted: z.string().min(1),
  /** Content type -> file name (without `.json`) */
  types: z.record(z.string(), z.string().min(1)),
  servedLocales: z.array(z.string().min(1)).min(1),
  credits: z.array(creditSchema),
});

export const providerSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  url: z.string().min(1),
  /** Absent when the provider licenses nothing itself (it passes on the SRD, under the SRD's license). */
  license: z.string().min(1).optional(),
  licenseText: z.string().optional(),
  /** Sentence printed before `licenseText` when the text is not the license named in `license`. */
  licenseTextNote: z.string().optional(),
  licenseFile: z.string().optional(),
  description: z.string().min(1),
});

export type Attribution = z.infer<typeof attributionSchema>;
export type Credit = z.infer<typeof creditSchema>;
export type SourceManifest = z.infer<typeof sourceManifestSchema>;
export type Provider = z.infer<typeof providerSchema>;

export const SOURCES: readonly SourceManifest[] = [srd51Json, srd52Json].map((json) =>
  sourceManifestSchema.parse(json),
);

export const PROVIDERS: readonly Provider[] = z.array(providerSchema).parse(providersJson);

/** The sources that hold entries of a content type, in manifest order. */
export function sourcesWith(type: string): readonly SourceManifest[] {
  return SOURCES.filter((source) => Object.hasOwn(source.types, type));
}

/** Content files of a source for the given locales, relative to the source folder. */
export function contentFiles(manifest: SourceManifest, locales: readonly string[]): string[] {
  const names = Object.values(manifest.types);
  return [
    ...names.map((name) => `${name}.json`),
    ...locales.flatMap((locale) => names.map((name) => `i18n/${locale}/${name}.json`)),
  ];
}
