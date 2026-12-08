/**
 * Imports the SRD creatures from 5etools into content/dnd5e/srd-5.1/ and srd-5.2/:
 *
 *   npm run content:creatures
 *
 * `creatures.json`: the creatures 5etools marks as SRD (MM and DMG for 5.1; XMM, XPHB and XDMG for 5.2). Rewrites the data and the English
 * texts, keeping the 5etools tags in the text. Translations (i18n/<locale>/) come from Weblate and
 * are never touched, apart from creating an empty file for Portuguese the first time.
 *
 * The plan 2026-12-08-criaturas-em-arquivo imported in parts, raising `MAX_CHALLENGE`; it now
 * covers every challenge of both SRDs. Every run rewrites the whole file from 5etools, and the load
 * test fails if a creature already served goes missing.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import {
  creatureDataSchema,
  creatureTextSchema,
} from '@shared/systems/dnd5e/content/creature.schema';

import { CONTENT_ROOT, writeContentFiles } from './5etools-common';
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

/** The parts imported so far, by source: every challenge of both SRDs. */
const MAX_CHALLENGE: Readonly<Partial<Record<CreatureBook, number>>> = {
  'srd-5.1': Infinity,
  'srd-5.2': Infinity,
};

const FILES: Readonly<Record<CreatureBook, string[]>> = {
  'srd-5.1': ['bestiary-mm.json', 'bestiary-dmg.json'],
  'srd-5.2': ['bestiary-xmm.json', 'bestiary-xphb.json', 'bestiary-xdmg.json'],
};

/** The English item names by id, for the SRD 5.2.1 Gear line (items are imported first). */
async function itemNames(book: CreatureBook) {
  const file = path.join(CONTENT_ROOT, book, 'i18n/en/items.json');
  const texts = JSON.parse(await readFile(file, 'utf8')) as Record<string, { name: string }>;
  return new Map(Object.entries(texts).map(([id, { name }]) => [id, name]));
}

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
    const items = await itemNames(book);
    const part = srd.filter((c) => challengeValue(c) <= max && !isSameBlockAsAnother(c.name, book));
    const n = await writeContentFiles(
      book,
      'creatures.json',
      creatureDataSchema,
      creatureTextSchema,
      part.map((c) => toCreature(c, book, items)),
    );
    counts.push(`SRD ${book.slice(4)} ${n} of ${srd.length} (challenge up to ${max})`);
  }
  console.log(`Creatures: ${counts.join('; ')}, from 5etools ${VERSION}`);
}

await main();
