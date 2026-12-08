import { contentIdFromName } from '@shared/content/content-key';
import type { RuleData, RuleText } from '@shared/systems/dnd5e/content/rule.schema';

import { SECTION_FIXES } from './5etools-book-rules-fixes';
import { type SrdFixes, applySrdFixes, renderSrd, toGm, unusedFixKeys } from './5etools-common';
import type { RulesBook } from './5etools-rules';
import type { Entry } from './5etools-spells';

/*
 * The SRD rules sections that 5etools only has inside the text of its books
 * (data/book/book-<id>.json), not as entries flagged SRD: the SRD 5.1 general rules (Inspiration,
 * Multiclassing, Cover, Resting…; the SRD 5.1 has no glossary) and the Multiclassing of the SRD
 * 5.2.1. Each one is a `rule` entry of rules.json named as the PDF titles the section, so its id is
 * `contentIdFromName` of the SRD title. What the SRD doesn't print, or what content/ already has
 * in another file (the actions, Concentration, Surprise, the senses, the items), is left out by
 * name (`omit`), and the text is fixed to the PDF's wording (`SECTION_FIXES`).
 */

export interface FiveToolsBook {
  data: Entry[];
}

export type BookId = 'PHB' | 'DMG' | 'MM' | 'XPHB';

export interface SrdSection {
  /** The SRD's title for the section, which gives the id. */
  name: string;
  /** The 5etools book with the text. */
  book: BookId;
  /**
   * Titles from the book's chapter (a top-level entry) down to the section; each one after the
   * chapter is looked for at any depth below the previous one and must be found exactly once.
   */
  path: readonly string[];
  /**
   * Blocks (at any depth) left out by title or table caption: not in the SRD, or already in another
   * content file.
   */
  omit?: readonly string[];
}

type Named = {
  type: string;
  name?: string;
  caption?: string;
  entries?: Entry[];
  items?: Entry[];
};

/** In `omit`, a table without a caption (the Tools table): the price lists are items.json. */
export const UNTITLED_TABLE = '(table without caption)';

/** What `omit` calls a block: its title, a table's caption, or `UNTITLED_TABLE`. */
const omitName = (entry: Named) =>
  entry.name ?? entry.caption ?? (entry.type === 'table' ? UNTITLED_TABLE : undefined);

const isNamed = (entry: Entry): entry is Named => typeof entry === 'object' && entry !== null;

const childrenOf = (entry: Named): Entry[] => [...(entry.entries ?? []), ...(entry.items ?? [])];

/** Blocks titled `name` below `entries`, not looking inside a match. */
function named(entries: Entry[], name: string): Named[] {
  return entries.flatMap((entry) => {
    if (!isNamed(entry)) return [];
    return entry.name === name ? [entry] : named(childrenOf(entry), name);
  });
}

function find(book: FiveToolsBook, path: readonly string[]): Named {
  let scope: Entry[] = book.data;
  let found: Named | undefined;
  for (const [depth, title] of path.entries()) {
    // The chapter is one of the book's top-level entries; the rest is looked for at any depth
    const matches =
      depth === 0
        ? scope.filter((e) => isNamed(e) && e.name === title).map((e) => e as Named)
        : named(scope, title);
    if (matches.length !== 1)
      throw new Error(
        `${path.join(' > ')}: "${title}" found ${matches.length} times in the 5etools book`,
      );
    found = matches[0];
    scope = childrenOf(found);
  }
  if (!found) throw new Error('empty path');
  return found;
}

/**
 * The entries without the omitted titled blocks (every block with that title, at any depth); stops
 * when one of them isn't there.
 */
function without(entries: Entry[], omit: readonly string[], where: string): Entry[] {
  const names = new Set(omit);
  const left = new Set(omit);
  const strip = (list: Entry[]): Entry[] =>
    list.flatMap((entry) => {
      if (!isNamed(entry)) return [entry];
      const name = omitName(entry);
      if (name && names.has(name)) {
        left.delete(name);
        return [];
      }
      const out: Named = { ...entry };
      if (entry.entries) out.entries = strip(entry.entries);
      if (entry.items) out.items = strip(entry.items);
      return [out];
    });
  const result = strip(entries);
  if (left.size)
    throw new Error(`${where}: blocks to leave out not found: ${[...left].join(', ')}`);
  return result;
}

const B = (name: string, path: readonly string[], omit?: readonly string[]): SrdSection => ({
  name,
  book: 'PHB',
  path,
  ...(omit ? { omit } : {}),
});
const D = (name: string, path: readonly string[], omit?: readonly string[]): SrdSection => ({
  ...B(name, path, omit),
  book: 'DMG',
});
const M = (name: string, path: readonly string[], omit?: readonly string[]): SrdSection => ({
  ...B(name, path, omit),
  book: 'MM',
});

/** The armor and tools the PHB describes one by one: each is an item of items.json. */
const ARMORS = [
  'Padded',
  'Leather',
  'Studded Leather',
  'Hide',
  'Chain Shirt',
  'Scale Mail',
  'Breastplate',
  'Half Plate',
  'Ring Mail',
  'Chain Mail',
  'Splint',
  'Plate',
];
const TOOLS = [
  "Artisan's Tools",
  'Disguise Kit',
  'Forgery Kit',
  'Gaming Set',
  'Herbalism Kit',
  'Musical Instrument',
  "Navigator's Tools",
  "Poisoner's Kit",
  "Thieves' Tools",
];

/**
 * The sections the SRD prints, in the PDF's order, and where 5etools has their text (plan
 * 2026-12-08-srd-completude, with the audit of every section of the SRD 5.1).
 */
export const SRD_SECTIONS: Readonly<Record<RulesBook, readonly SrdSection[]>> = {
  'srd-5.1': [
    // Beyond 1st Level (p. 56–61)
    B('Beyond 1st Level', ['Step-by-Step Characters', 'Beyond 1st Level'], ['Tiers of Play']),
    B('Multiclassing', ['Customization Options', 'Multiclassing'], ['Starting Equipment']),
    B(
      'Alignment',
      ['Personality and Background', 'Character Details', 'Alignment'],
      ['Tika and Artemis: Alignment'],
    ),
    // The two tables are languages.json
    B(
      'Languages',
      ['Personality and Background', 'Character Details', 'Languages'],
      ['Standard Languages', 'Exotic Languages'],
    ),
    B('Inspiration', ['Personality and Background', 'Inspiration']),
    B(
      'Backgrounds',
      ['Personality and Background', 'Backgrounds'],
      ['Tika and Artemis: Backgrounds'],
    ),
    // Equipment (p. 62–74): the coins open the chapter, without a title of their own
    B('Equipment', ['Equipment', 'Wealth', 'Coinage']),
    B('Selling Treasure', ['Equipment', 'Wealth', 'Selling Treasure']),
    // The price tables and the armor, weapons, tools, mounts and vehicles are items.json
    B(
      'Armor',
      ['Equipment', 'Armor and Shields'],
      ['Variant: Equipment Sizes', 'Armor', ...ARMORS],
    ),
    B('Weapons', ['Equipment', 'Weapons'], ['Weapons', 'Special Weapons']),
    B('Tools', ['Equipment', 'Tools'], [UNTITLED_TABLE, ...TOOLS]),
    B(
      'Mounts and Vehicles',
      ['Equipment', 'Mounts and Vehicles'],
      ['Mounts and Other Animals', 'Tack, Harness, and Drawn Vehicles', 'Waterborne Vehicles'],
    ),
    B('Expenses', ['Equipment', 'Expenses']),
    // Feats (p. 75)
    B('Feats', ['Customization Options', 'Feats']),
    // Using Ability Scores (p. 76–83)
    B('Ability Scores and Modifiers', ['Using Ability Scores', 'Ability Scores and Modifiers']),
    B('Advantage and Disadvantage', ['Using Ability Scores', 'Advantage and Disadvantage']),
    B('Proficiency Bonus', ['Using Ability Scores', 'Proficiency Bonus']),
    B('Ability Checks', ['Using Ability Scores', 'Ability Checks']),
    B(
      'Using Each Ability',
      ['Using Ability Scores', 'Using Each Ability'],
      ['Finding a Hidden Object'],
    ),
    B('Saving Throws', ['Using Ability Scores', 'Saving Throws']),
    // Adventuring (p. 84–89); 5etools nests the other sections inside Movement
    B('Time', ['Adventuring', 'Time']),
    B(
      'Movement',
      ['Adventuring', 'Movement'],
      [
        'Activity While Traveling',
        'The Environment',
        'Social Interaction',
        'Resting',
        'Between Adventures',
      ],
    ),
    // The senses are senses.json (p. 86)
    B(
      'The Environment',
      ['Adventuring', 'The Environment'],
      ['Blindsight', 'Darkvision', 'Truesight'],
    ),
    B('Resting', ['Adventuring', 'Resting']),
    B('Between Adventures', ['Adventuring', 'Between Adventures']),
    // Combat (p. 90–99); the actions are actions.json, Surprise is the status Surprised. Stabilizing
    // a Creature stays: the action of the same name has only its last two paragraphs
    B('Combat Step by Step', ['Combat', 'Combat Step by Step']),
    B(
      'The Order of Combat',
      ['Combat', 'The Order of Combat'],
      ['Surprise', 'Other Activity on Your Turn'],
    ),
    B('Movement and Position', ['Combat', 'Movement and Position'], ['Variant: Playing on a Grid']),
    B(
      'Making an Attack',
      ['Combat', 'Making an Attack'],
      [
        'Opportunity Attacks',
        'Two-Weapon Fighting',
        'Contests in Combat',
        'Grappling',
        'Shoving a Creature',
      ],
    ),
    B('Cover', ['Combat', 'Cover']),
    B('Damage and Healing', ['Combat', 'Damage and Healing'], ['Describing the Effects of Damage']),
    B('Mounted Combat', ['Combat', 'Mounted Combat']),
    B('Underwater Combat', ['Combat', 'Underwater Combat']),
    // Spellcasting (p. 100–104); Concentration is the status
    B('What Is a Spell?', ['Spellcasting', 'What is a Spell?']),
    B(
      'Casting a Spell',
      ['Spellcasting', 'Casting a Spell'],
      ['Concentration', 'The Weave of Magic'],
    ),
    // The Game Master's rules (p. 195–207 and 251–260); the samples are traps, diseases, items
    D('Traps', ['Adventure Environments', 'Traps'], ['Sample Traps']),
    D('Diseases', ['Running the Game', 'Diseases'], ['Sample Diseases']),
    D('Madness', ['Running the Game', 'Madness']),
    D('Objects', ['Running the Game', 'Objects']),
    D(
      'Poisons',
      ['Running the Game', 'Poisons'],
      ['Poisons', 'Sample Poisons', 'Purchasing Poison', 'Crafting and Harvesting Poison'],
    ),
    D('Attunement', ['Treasure', 'Attunement']),
    D('Wearing and Wielding Items', ['Treasure', 'Wearing and Wielding Items']),
    D('Activating an Item', ['Treasure', 'Activating an Item'], ['Magic Item Formulas']),
    D(
      'Sentient Magic Items',
      ['Treasure', 'Sentient Magic Items'],
      ['Characteristics', 'Sample Sentient Items'],
    ),
    // Tremorsense is senses.json (p. 257); the other three senses here are the monster rules' own
    M('Monsters', ['Introduction', 'Statistics'], ['Tremorsense']),
    M('Modifying Creatures', ['Introduction', 'Modifying Creatures']),
    M('Legendary Creatures', ['Introduction', 'Legendary Creatures']),
  ],
  'srd-5.2': [
    {
      name: 'Multiclassing',
      book: 'XPHB',
      path: ['Chapter 2: Creating a Character', 'Multiclassing'],
    },
  ],
};

/** The 5etools books the sections come from, by id. */
export type FiveToolsBooks = Readonly<Record<BookId, FiveToolsBook>>;

export function toSectionRule(
  section: SrdSection,
  book: FiveToolsBook,
  source: RulesBook,
): { data: RuleData; text: RuleText } {
  const found = find(book, section.path);
  const entries = without(childrenOf(found), section.omit ?? [], section.name);
  const fixes: SrdFixes = SECTION_FIXES[source];
  return {
    data: { id: contentIdFromName(section.name) },
    text: {
      name: section.name,
      description: toGm(applySrdFixes(fixes, `section:${section.name}`, renderSrd(entries))),
    },
  };
}

/** Sections the fix table names that the import doesn't have. */
export const unusedSectionFixes = (source: RulesBook, names: readonly string[]) =>
  unusedFixKeys(
    SECTION_FIXES[source],
    names.map((name) => `section:${name}`),
  );
