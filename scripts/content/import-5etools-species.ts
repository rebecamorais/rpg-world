/**
 * Imports the SRD 5.1 races (with their SRD subraces) and the SRD 5.2 species from 5etools into
 * content/dnd5e/srd-5.1/ and srd-5.2/.
 *
 *   npm run content:species
 *
 * Only entries 5etools marks as SRD (`srd`, `srd52`). Rewrites the rules data and the English
 * texts, keeping the 5etools tags in the text. Translations (i18n/<locale>/) come from Weblate and
 * are never touched, apart from creating an empty file for Portuguese the first time.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

import { speciesDataSchema, speciesTextSchema } from '@shared/systems/dnd5e/content/species.schema';

import { writeFormatted } from '../write-formatted';
import { VERSION, fetchJson } from './5etools-source';
import {
  type FiveToolsRace,
  type FiveToolsSubrace,
  type SpeciesBook,
  isSrdSpecies,
  toSpecies,
} from './5etools-species';

const ROOT = path.join(import.meta.dirname, '../../content/dnd5e');

const write = (file: string, data: unknown) => writeFormatted(file, JSON.stringify(data));

async function importBook(book: SpeciesBook, races: FiveToolsRace[], subraces: FiveToolsSubrace[]) {
  const converted = races
    .filter((race) => isSrdSpecies(race, book))
    .map((race) => toSpecies(race, subraces, book))
    .sort((a, b) => a.data.id.localeCompare(b.data.id));
  const data = z.array(speciesDataSchema).parse(converted.map((c) => c.data));
  const texts = Object.fromEntries(
    converted.map((c) => [c.data.id, speciesTextSchema.parse(c.text)]),
  );

  const out = path.join(ROOT, book);
  await write(path.join(out, 'species.json'), data);
  await write(path.join(out, 'i18n/en/species.json'), texts);
  const pt = path.join(out, 'i18n/pt/species.json');
  if (!existsSync(pt)) await write(pt, {});
  const subraceCount = data.reduce((n, species) => n + (species.subraces?.length ?? 0), 0);
  return `SRD ${book.slice(4)} ${data.length}${subraceCount ? ` (+${subraceCount} subraces)` : ''}`;
}

async function main() {
  const { race, subrace } = await fetchJson<{ race: FiveToolsRace[]; subrace: FiveToolsSubrace[] }>(
    'races.json',
  );
  const counts = [
    await importBook('srd-5.2', race, subrace),
    await importBook('srd-5.1', race, subrace),
  ];
  console.log(`Species: ${counts.join(', ')}, from 5etools ${VERSION}`);
}

await main();
