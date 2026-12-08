/**
 * Imports the SRD 5.1 and SRD 5.2 optional features (Eldritch Invocations, Metamagic, and in 5.1
 * Fighting Styles and Pact Boons) from 5etools into content/dnd5e/srd-5.1/ and
 * srd-5.2/.
 *
 *   npm run content:optional-features
 *
 * Only entries 5etools marks as SRD (`srd`, `srd52`). Rewrites the rules data and the English
 * texts, keeping the 5etools tags in the text. Translations (i18n/<locale>/) come from Weblate and
 * are never touched, apart from creating an empty file for Portuguese the first time.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

import {
  optionalFeatureDataSchema,
  optionalFeatureTextSchema,
} from '@shared/systems/dnd5e/content/optional-feature.schema';

import { writeFormatted } from '../write-formatted';
import {
  type FiveToolsOptionalFeature,
  type OptionalFeatureBook,
  isSrdOptionalFeature,
  toOptionalFeature,
  unusedSrdFixes,
} from './5etools-optional-features';
import { VERSION, fetchJson } from './5etools-source';

const ROOT = path.join(import.meta.dirname, '../../content/dnd5e');

const write = (file: string, data: unknown) => writeFormatted(file, JSON.stringify(data));

async function importBook(book: OptionalFeatureBook, features: FiveToolsOptionalFeature[]) {
  const converted = features
    .filter((feature) => isSrdOptionalFeature(feature, book))
    .map(toOptionalFeature)
    .sort((a, b) => a.data.id.localeCompare(b.data.id));
  const data = z.array(optionalFeatureDataSchema).parse(converted.map((c) => c.data));
  const texts = Object.fromEntries(
    converted.map((c) => [c.data.id, optionalFeatureTextSchema.parse(c.text)]),
  );

  const out = path.join(ROOT, book);
  await write(path.join(out, 'optional-features.json'), data);
  await write(path.join(out, 'i18n/en/optional-features.json'), texts);
  const pt = path.join(out, 'i18n/pt/optional-features.json');
  if (!existsSync(pt)) await write(pt, {});
  return `SRD ${book.slice(4)} ${data.length}`;
}

async function main() {
  const { optionalfeature } = await fetchJson<{ optionalfeature: FiveToolsOptionalFeature[] }>(
    'optionalfeatures.json',
  );
  const unused = unusedSrdFixes(
    optionalfeature
      .filter((f) => isSrdOptionalFeature(f, 'srd-5.1') || isSrdOptionalFeature(f, 'srd-5.2'))
      .map((f) => `${f.name}|${f.source}`),
  );
  if (unused.length)
    throw new Error(`SRD fixes for optional features 5etools no longer has: ${unused.join(', ')}`);
  const counts = [
    await importBook('srd-5.2', optionalfeature),
    await importBook('srd-5.1', optionalfeature),
  ];
  console.log(`Optional features: ${counts.join(', ')}, from 5etools ${VERSION}`);
}

await main();
