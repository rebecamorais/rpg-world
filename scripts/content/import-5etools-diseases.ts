/**
 * Imports the SRD diseases from 5etools into content/dnd5e/srd-5.1/ and srd-5.2/:
 *
 *   npm run content:diseases
 *
 * `diseases.json` (`disease` in 5etools `conditionsdiseases.json`): only the DMG/XDMG entries
 * 5etools marks as SRD. Rewrites the data and the English texts, keeping the 5etools tags in the
 * text. Translations (i18n/<locale>/) come from Weblate and are never touched, apart from creating
 * an empty file for Portuguese the first time.
 */
import { diseaseDataSchema, diseaseTextSchema } from '@shared/systems/dnd5e/content/disease.schema';

import { writeContentFiles } from './5etools-common';
import { type FiveToolsDisease, isSrdDisease, toDisease, unusedSrdFixes } from './5etools-diseases';
import { VERSION, fetchJson } from './5etools-source';

async function main() {
  const { disease } = await fetchJson<{ disease: FiveToolsDisease[] }>('conditionsdiseases.json');

  const counts: string[] = [];
  for (const book of ['srd-5.1', 'srd-5.2'] as const) {
    const srd = disease.filter((d) => isSrdDisease(d, book));
    const unused = unusedSrdFixes(
      book,
      srd.map(({ name }) => name),
    );
    if (unused.length)
      throw new Error(`${book}: SRD fixes for entries 5etools no longer has: ${unused.join(', ')}`);
    const n = await writeContentFiles(
      book,
      'diseases.json',
      diseaseDataSchema,
      diseaseTextSchema,
      srd.map((d) => toDisease(d, book)),
    );
    counts.push(`SRD ${book.slice(4)} ${n}`);
  }
  console.log(`Diseases: ${counts.join('; ')}, from 5etools ${VERSION}`);
}

await main();
