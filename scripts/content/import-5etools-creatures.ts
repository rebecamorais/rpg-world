/**
 * Imports the SRD creatures from 5etools into content/dnd5e/srd-5.1/:
 *
 *   npm run content:creatures
 *
 * `creatures.json`: the MM/DMG creatures 5etools marks as SRD. Rewrites the data and the English
 * texts, keeping the 5etools tags in the text. Translations (i18n/<locale>/) come from Weblate and
 * are never touched, apart from creating an empty file for Portuguese the first time.
 *
 * The plan 2026-12-08-criaturas-em-arquivo imports in parts: part 1 is challenge 0 to 1 of the
 * SRD 5.1. Every run rewrites the whole file from 5etools, so a later part only raises `MAX_CHALLENGE`
 * (and the load test fails if a creature already served goes missing).
 */
import {
  creatureDataSchema,
  creatureTextSchema,
} from '@shared/systems/dnd5e/content/creature.schema';

import { writeContentFiles } from './5etools-common';
import {
  type CreatureBook,
  type FiveToolsCreature,
  challengeValue,
  isSameBlockAsAnother,
  isSrdCreature,
  toCreature,
  unusedSrdFixes,
} from './5etools-creatures';
import { VERSION, fetchJson } from './5etools-source';

/** The parts imported so far, by source (part 1: challenge 0 to 1 of the SRD 5.1). */
const MAX_CHALLENGE: Readonly<Partial<Record<CreatureBook, number>>> = { 'srd-5.1': Infinity };

const FILES: Readonly<Record<CreatureBook, string[]>> = {
  'srd-5.1': ['bestiary-mm.json', 'bestiary-dmg.json'],
  'srd-5.2': ['bestiary-xmm.json', 'bestiary-xphb.json', 'bestiary-xdmg.json'],
};

async function main() {
  const counts: string[] = [];
  for (const [book, max] of Object.entries(MAX_CHALLENGE) as [CreatureBook, number][]) {
    const files = await Promise.all(
      FILES[book].map((f) => fetchJson<{ monster: FiveToolsCreature[] }>(`bestiary/${f}`)),
    );
    const srd = files.flatMap((f) => f.monster).filter((c) => isSrdCreature(c as never, book));
    const unused = unusedSrdFixes(
      book,
      srd.map(({ name }) => name),
    );
    if (unused.length)
      throw new Error(
        `${book}: SRD fixes for creatures 5etools no longer has: ${unused.join(', ')}`,
      );
    const part = srd.filter((c) => challengeValue(c) <= max && !isSameBlockAsAnother(c.name, book));
    const n = await writeContentFiles(
      book,
      'creatures.json',
      creatureDataSchema,
      creatureTextSchema,
      part.map((c) => toCreature(c, book)),
    );
    counts.push(`SRD ${book.slice(4)} ${n} of ${srd.length} (challenge up to ${max})`);
  }
  console.log(`Creatures: ${counts.join('; ')}, from 5etools ${VERSION}`);
}

await main();
