/**
 * Imports the SRD 5.1 and SRD 5.2 languages from 5etools into content/dnd5e/srd-5.1/ and srd-5.2/.
 *
 *   npm run content:languages
 *
 * Only entries 5etools marks as SRD (`srd`, `srd52`). Rewrites the rules data and the English
 * texts. Translations (i18n/<locale>/) come from Weblate and are never touched, apart from creating
 * an empty file for Portuguese the first time.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

import {
  languageDataSchema,
  languageTextSchema,
} from '@shared/systems/dnd5e/content/language.schema';

import { writeFormatted } from '../write-formatted';
import {
  type FiveToolsLanguage,
  type LanguageBook,
  isSrdLanguage,
  toLanguage,
} from './5etools-languages';
import { VERSION, fetchJson } from './5etools-source';

const ROOT = path.join(import.meta.dirname, '../../content/dnd5e');

const write = (file: string, data: unknown) => writeFormatted(file, JSON.stringify(data));

async function importBook(book: LanguageBook, languages: FiveToolsLanguage[]) {
  const converted = languages
    .filter((language) => isSrdLanguage(language, book))
    .map((language) => toLanguage(language, book))
    .sort((a, b) => a.data.id.localeCompare(b.data.id));
  const data = z.array(languageDataSchema).parse(converted.map((c) => c.data));
  const texts = Object.fromEntries(
    converted.map((c) => [c.data.id, languageTextSchema.parse(c.text)]),
  );

  const out = path.join(ROOT, book);
  await write(path.join(out, 'languages.json'), data);
  await write(path.join(out, 'i18n/en/languages.json'), texts);
  const pt = path.join(out, 'i18n/pt/languages.json');
  if (!existsSync(pt)) await write(pt, {});
  return `SRD ${book.slice(4)} ${data.length}`;
}

async function main() {
  const { language } = await fetchJson<{ language: FiveToolsLanguage[] }>('languages.json');
  const counts = [await importBook('srd-5.2', language), await importBook('srd-5.1', language)];
  console.log(`Languages: ${counts.join(', ')}, from 5etools ${VERSION}`);
}

await main();
