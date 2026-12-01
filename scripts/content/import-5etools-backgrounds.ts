/**
 * Imports the SRD 5.1 background and the SRD 5.2 backgrounds from 5etools into
 * content/dnd5e/srd-5.1/ and srd-5.2/. Run `content:feats` first: a background's Origin feat must
 * be in the same book's feats.
 *
 *   npm run content:backgrounds
 *
 * Only entries 5etools marks as SRD (`srd`, `srd52`). Rewrites the rules data and the English
 * texts, keeping the 5etools tags in the text. Translations (i18n/<locale>/) come from Weblate and
 * are never touched, apart from creating an empty file for Portuguese the first time.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

import {
  backgroundDataSchema,
  backgroundTextSchema,
} from '@shared/systems/dnd5e/content/background.schema';
import type { FeatData } from '@shared/systems/dnd5e/content/feat.schema';

import { writeFormatted } from '../write-formatted';
import {
  type BackgroundBook,
  type FiveToolsBackground,
  isSrdBackground,
  toBackground,
} from './5etools-backgrounds';
import { VERSION, fetchJson } from './5etools-source';

const ROOT = path.join(import.meta.dirname, '../../content/dnd5e');

const write = (file: string, data: unknown) => writeFormatted(file, JSON.stringify(data));

const read = <T>(book: BackgroundBook, file: string) =>
  JSON.parse(readFileSync(path.join(ROOT, book, file), 'utf8')) as T[];
const idsIn = (book: BackgroundBook, file: string) =>
  new Set(read<{ id: string }>(book, file).map((entry) => entry.id));

async function importBook(book: BackgroundBook, backgrounds: FiveToolsBackground[]) {
  const converted = backgrounds
    .filter((background) => isSrdBackground(background, book))
    .map(toBackground)
    .sort((a, b) => a.data.id.localeCompare(b.data.id));
  const data = z.array(backgroundDataSchema).parse(converted.map((c) => c.data));

  // What a background points to must exist in the same book
  const feats = new Map(read<FeatData>(book, 'feats.json').map((feat) => [feat.id, feat]));
  const items = idsIn(book, 'items.json');
  for (const background of data) {
    const { feat } = background;
    if (feat && !feats.has(feat.id))
      throw new Error(`${background.id}: feat ${feat.id} is not in ${book}`);
    if (feat?.spellList && !feats.get(feat.id)?.spellLists?.includes(feat.spellList))
      throw new Error(`${background.id}: ${feat.id} has no ${feat.spellList} spell list`);
    const missing = background.tools.filter((tool) => !items.has(tool));
    if (missing.length) throw new Error(`${background.id}: tools not in ${book}: ${missing}`);
  }

  const texts = Object.fromEntries(
    converted.map((c) => [c.data.id, backgroundTextSchema.parse(c.text)]),
  );
  const out = path.join(ROOT, book);
  await write(path.join(out, 'backgrounds.json'), data);
  await write(path.join(out, 'i18n/en/backgrounds.json'), texts);
  const pt = path.join(out, 'i18n/pt/backgrounds.json');
  if (!existsSync(pt)) await write(pt, {});
  return `SRD ${book.slice(4)} ${data.length}`;
}

async function main() {
  const { background } = await fetchJson<{ background: FiveToolsBackground[] }>('backgrounds.json');
  const counts = [await importBook('srd-5.2', background), await importBook('srd-5.1', background)];
  console.log(`Backgrounds: ${counts.join(', ')}, from 5etools ${VERSION}`);
}

await main();
