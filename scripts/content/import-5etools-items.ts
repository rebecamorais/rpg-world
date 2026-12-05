/**
 * Imports the SRD items from 5etools into content/dnd5e/srd-5.1/ and srd-5.2/.
 *
 *   npm run content:items
 *
 * The mundane entries 5etools marks as SRD (`srd`, `srd52`), from the player's and the master's
 * books (#281), and the magic items of the types 5etools-items.ts imports so far: potions, spell
 * scrolls, rings, rods, wands and staffs, magic weapons and armor, and the generic variants of
 * magicvariants.json as one item each (#280). An entry the SRD calls by another name gets the SRD's. Rewrites the
 * rules data and the English texts, keeping the 5etools tags in the text. The SRD 5.2 also gets the weapon mastery
 * properties (weapon-masteries.json), which its weapons name in `mastery` (#282). Translations (i18n/<locale>/) come from
 * Weblate and are never touched, apart from creating an empty file for Portuguese the first time.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

import { itemDataSchema, itemTextSchema } from '@shared/systems/dnd5e/content/item.schema';
import {
  weaponMasteryDataSchema,
  weaponMasteryTextSchema,
} from '@shared/systems/dnd5e/content/weapon-mastery.schema';

import { writeFormatted } from '../write-formatted';
import {
  type FiveToolsItem,
  type FiveToolsItemEntry,
  type FiveToolsItemMastery,
  type FiveToolsMagicVariant,
  type ItemBook,
  isSrdItem,
  isSrdVariant,
  isSrdWeaponMastery,
  toItemData,
  toItemId,
  toItemText,
  toVariantItem,
  toWeaponMastery,
  unseenListedItems,
  withItemEntries,
} from './5etools-items';
import { VERSION, fetchJson } from './5etools-source';

const ROOT = path.join(import.meta.dirname, '../../content/dnd5e');

const write = (file: string, data: unknown) => writeFormatted(file, JSON.stringify(data));

const writeTexts = async (out: string, name: string, texts: Record<string, unknown>) => {
  await write(path.join(out, `i18n/en/${name}.json`), texts);
  const pt = path.join(out, `i18n/pt/${name}.json`);
  if (!existsSync(pt)) await write(pt, {});
};

/** Writes the SRD 5.2 mastery properties and returns their ids. */
async function importMasteries(all: FiveToolsItemMastery[]) {
  const converted = all
    .filter(isSrdWeaponMastery)
    .map(toWeaponMastery)
    .sort((a, b) => a.data.id.localeCompare(b.data.id));
  const data = z.array(weaponMasteryDataSchema).parse(converted.map((c) => c.data));
  const texts = Object.fromEntries(
    converted.map((c) => [c.data.id, weaponMasteryTextSchema.parse(c.text)]),
  );
  const out = path.join(ROOT, 'srd-5.2');
  await write(path.join(out, 'weapon-masteries.json'), data);
  await writeTexts(out, 'weapon-masteries', texts);
  return new Set(data.map((m) => m.id));
}

async function importBook(
  book: ItemBook,
  all: FiveToolsItem[],
  variants: FiveToolsMagicVariant[],
  withShared: (items: FiveToolsItem[]) => FiveToolsItem[],
  masteries: Set<string>,
) {
  const srd = all.filter((item) => isSrdItem(item, book));
  // A generic variant is made from the book's mundane SRD items
  const bases = srd.filter((item) => (item.rarity ?? 'none') === 'none');
  const generic = variants
    .filter((variant) => isSrdVariant(variant, book))
    .map((variant) => toVariantItem(variant, bases));
  const items = withShared([...srd, ...generic]);
  const unseen = unseenListedItems(book, items);
  if (unseen.length) throw new Error(`${book}: listed items 5etools no longer has: ${unseen}`);
  const sorted = [...items].sort((a, b) => toItemId(a).localeCompare(toItemId(b)));
  const ids = new Set<string>();
  for (const item of sorted) {
    const id = toItemId(item);
    if (ids.has(id)) throw new Error(`${book}: two items with id "${id}" (${item.name})`);
    ids.add(id);
  }
  const data = z.array(itemDataSchema).parse(sorted.map(toItemData));
  // Weapon mastery is 2024 only: the SRD 5.1 has no file for it
  const unknown = data.filter(
    (item) => item.mastery && (book === 'srd-5.1' || !masteries.has(item.mastery)),
  );
  if (unknown.length) {
    throw new Error(`${book}: mastery not in weapon-masteries.json: ${unknown.map((i) => i.id)}`);
  }
  const texts = Object.fromEntries(
    sorted.map((item) => [toItemId(item), itemTextSchema.parse(toItemText(item))]),
  );

  const out = path.join(ROOT, book);
  await write(path.join(out, 'items.json'), data);
  await writeTexts(out, 'items', texts);
  return data.length;
}

async function main() {
  const [{ baseitem, itemMastery, itemEntry }, { item }, { magicvariant }] = await Promise.all([
    fetchJson<{
      baseitem: FiveToolsItem[];
      itemMastery: FiveToolsItemMastery[];
      itemEntry: FiveToolsItemEntry[];
    }>('items-base.json'),
    fetchJson<{ item: FiveToolsItem[] }>('items.json'),
    fetchJson<{ magicvariant: FiveToolsMagicVariant[] }>('magicvariants.json'),
  ]);
  const all = [...baseitem, ...item];
  const withShared = (items: FiveToolsItem[]) => items.map((i) => withItemEntries(i, itemEntry));
  const masteries = await importMasteries(itemMastery);
  const n52 = await importBook('srd-5.2', all, magicvariant, withShared, masteries);
  const n51 = await importBook('srd-5.1', all, magicvariant, withShared, masteries);
  console.log(
    `Items: SRD 5.2 ${n52} (${masteries.size} weapon masteries), SRD 5.1 ${n51}, from 5etools ${VERSION}`,
  );
}

await main();
