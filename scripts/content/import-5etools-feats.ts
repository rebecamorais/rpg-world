/**
 * Imports the SRD 5.1 feat and the SRD 5.2 feats from 5etools into content/dnd5e/srd-5.1/ and
 * srd-5.2/.
 *
 *   npm run content:feats
 *
 * Only entries 5etools marks as SRD (`srd`, `srd52`). Rewrites the rules data and the English
 * texts, keeping the 5etools tags in the text. Translations (i18n/<locale>/) come from Weblate and
 * are never touched, apart from creating an empty file for Portuguese the first time.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

import { featDataSchema, featTextSchema } from '@shared/systems/dnd5e/content/feat.schema';

import { writeFormatted } from '../write-formatted';
import { type FeatBook, type FiveToolsFeat, isSrdFeat, toFeat } from './5etools-feats';
import { VERSION, fetchJson } from './5etools-source';

const ROOT = path.join(import.meta.dirname, '../../content/dnd5e');

const write = (file: string, data: unknown) => writeFormatted(file, JSON.stringify(data));

async function importBook(book: FeatBook, feats: FiveToolsFeat[]) {
  const converted = feats
    .filter((feat) => isSrdFeat(feat, book))
    .map(toFeat)
    .sort((a, b) => a.data.id.localeCompare(b.data.id));
  const data = z.array(featDataSchema).parse(converted.map((c) => c.data));
  const texts = Object.fromEntries(converted.map((c) => [c.data.id, featTextSchema.parse(c.text)]));

  const out = path.join(ROOT, book);
  await write(path.join(out, 'feats.json'), data);
  await write(path.join(out, 'i18n/en/feats.json'), texts);
  const pt = path.join(out, 'i18n/pt/feats.json');
  if (!existsSync(pt)) await write(pt, {});
  return `SRD ${book.slice(4)} ${data.length}`;
}

async function main() {
  const { feat } = await fetchJson<{ feat: FiveToolsFeat[] }>('feats.json');
  const counts = [await importBook('srd-5.2', feat), await importBook('srd-5.1', feat)];
  console.log(`Feats: ${counts.join(', ')}, from 5etools ${VERSION}`);
}

await main();
