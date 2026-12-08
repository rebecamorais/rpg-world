/**
 * Imports the SRD traps and hazards from 5etools into content/dnd5e/srd-5.1/ and srd-5.2/:
 *
 *   npm run content:traps
 *
 * - `traps.json`: the DMG/XDMG traps 5etools marks as SRD.
 * - `hazards.json`: only in the SRD 5.2.1 (the XDMG environmental effects and the glossary's
 *   hazards, which 5etools files under the XPHB).
 *
 * Rewrites the data and the English texts, keeping the 5etools tags in the text. Translations
 * (i18n/<locale>/) come from Weblate and are never touched, apart from creating an empty file for
 * Portuguese the first time.
 */
import {
  hazardDataSchema,
  hazardTextSchema,
  trapDataSchema,
  trapTextSchema,
} from '@shared/systems/dnd5e/content/trap.schema';

import { writeContentFiles } from './5etools-common';
import { VERSION, fetchJson } from './5etools-source';
import {
  type FiveToolsHazard,
  type FiveToolsTrap,
  isSrdEntry,
  toHazard,
  toTrap,
  unusedSrdFixes,
} from './5etools-traps';

async function main() {
  const { trap, hazard } = await fetchJson<{ trap: FiveToolsTrap[]; hazard: FiveToolsHazard[] }>(
    'trapshazards.json',
  );

  const counts: string[] = [];
  for (const book of ['srd-5.1', 'srd-5.2'] as const) {
    const traps = trap.filter((t) => isSrdEntry(t, book));
    const hazards = hazard.filter((h) => isSrdEntry(h, book));
    const unused = unusedSrdFixes(book, [
      ...traps.map(({ name }) => `trap:${name}`),
      ...hazards.map(({ name }) => `hazard:${name}`),
    ]);
    if (unused.length)
      throw new Error(`${book}: SRD fixes for entries 5etools no longer has: ${unused.join(', ')}`);

    const nTraps = await writeContentFiles(
      book,
      'traps.json',
      trapDataSchema,
      trapTextSchema,
      traps.map((t) => toTrap(t, book)),
    );
    const nHazards = hazards.length
      ? await writeContentFiles(
          book,
          'hazards.json',
          hazardDataSchema,
          hazardTextSchema,
          hazards.map((h) => toHazard(h, book)),
        )
      : 0;
    counts.push(`SRD ${book.slice(4)} ${nTraps} traps, ${nHazards} hazards`);
  }
  console.log(`Traps and hazards: ${counts.join('; ')}, from 5etools ${VERSION}`);
}

await main();
