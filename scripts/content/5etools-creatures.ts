import { contentIdFromName } from '@shared/content/content-key';
import type { SkillKey } from '@shared/systems/dnd5e/constants/skill';
import {
  CREATURE_SIZES,
  CREATURE_TYPES,
  type CreatureData,
  type CreatureText,
  DAMAGE_TYPES,
  type DamageType,
} from '@shared/systems/dnd5e/content/creature.schema';

import { type SrdFixes, applySrdFixes, checkFields, renderSrd } from './5etools-common';
import type { Entry } from './5etools-spells';

/*
 * Converts the 5etools bestiary (data/bestiary/bestiary-*.json) to the content format. Only the
 * fields the conversion reads are typed; any other field, and any shape of a field the conversion
 * doesn't know, stops the import (plan 2026-12-08-criaturas-em-arquivo: fail closed).
 */

type Size = (typeof CREATURE_SIZES)[number];
type Ability = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';

type Ac = number | { ac: number; from?: string[]; condition?: string; braces?: boolean };
type Speed = number | { number: number; condition: string };
type DamageEntry =
  | string
  | { special: string }
  | ({ note?: string; preNote?: string; cond?: boolean } & Partial<
      Record<'resist' | 'immune' | 'vulnerable', string[]>
    >);

interface Block {
  name: string;
  entries: Entry[];
}

interface Spellcasting {
  name: string;
  type?: string;
  headerEntries?: Entry[];
  footerEntries?: Entry[];
  will?: string[];
  daily?: Record<string, string[]>;
  spells?: Record<string, { slots?: number; lower?: number; spells: string[] }>;
  ability?: Ability;
  displayAs?: string;
  hidden?: string[];
}

export interface FiveToolsCreature extends Partial<Record<Ability, number>> {
  name: string;
  source: string;
  size: Size[];
  type:
    | string
    | {
        type: string;
        tags?: (string | { tag: string; prefix?: string; prefixHidden?: boolean })[];
        swarmSize?: Size;
      };
  alignment?: (string | { alignment: string[]; chance?: number; note?: string })[];
  ac: Ac[];
  hp: { average: number; formula: string } | { special: string };
  speed: Partial<Record<'walk' | 'burrow' | 'climb' | 'fly' | 'swim', Speed>> & {
    canHover?: boolean;
  };
  save?: Partial<Record<Ability, string>>;
  skill?: Record<string, string>;
  senses?: string[];
  passive: number;
  languages?: string[];
  /** Missing for the Avatar of Death, which has no challenge. */
  cr?: string | { cr: string; lair?: string; coven?: string; xp?: number };
  resist?: DamageEntry[];
  immune?: DamageEntry[];
  vulnerable?: DamageEntry[];
  conditionImmune?: string[];
  trait?: Block[];
  action?: Block[];
  reaction?: Block[];
  legendary?: Block[];
  legendaryActions?: number;
  legendaryHeader?: Entry[];
  spellcasting?: Spellcasting[];
  /** The Monster Manual's variant boxes ("Variant: Diseased Giant Rats"). */
  variant?: { type: string; name: string; entries: Entry[] }[];
  shortName?: string | true;
  isNamedCreature?: boolean;
  isNpc?: boolean;
}

/** The SRD's creatures: the monster book's, the GM book's (Avatar of Death) and the spells' (XPHB). */
const BOOKS = {
  'srd-5.1': { sources: ['MM', 'DMG'], flag: 'srd' },
  'srd-5.2': { sources: ['XMM', 'XDMG', 'XPHB'], flag: 'srd52' },
} as const;

export type CreatureBook = keyof typeof BOOKS;

export const isSrdCreature = (
  creature: { source: string } & Record<string, unknown>,
  book: CreatureBook,
) =>
  (BOOKS[book].sources as readonly string[]).includes(creature.source) &&
  creature[BOOKS[book].flag] === true;

/**
 * 5etools index fields: tags it computes from the text, links to images, sounds and other books, and
 * fields of things the SRD doesn't print (`environment`, the habitat). `_versions` are 5etools'
 * own stat blocks built from a variant box; the SRD's boxes are read from `variant` (`SRD_VARIANTS`).
 */
const IGNORED = [
  'page',
  'srd',
  'srd52',
  'basicRules',
  'basicRules2024',
  'reprintedAs',
  'otherSources',
  'referenceSources',
  'hasToken',
  'hasFluff',
  'hasFluffImages',
  'soundClip',
  'altArt',
  'environment',
  'group',
  'familiar',
  'alias',
  'attachedItems',
  'dragonAge',
  'dragonCastingColor',
  'legendaryGroup',
  '_versions',
  'senseTags',
  'traitTags',
  'actionTags',
  'languageTags',
  'damageTags',
  'damageTagsSpell',
  'damageTagsLegendary',
  'spellcastingTags',
  'miscTags',
  'conditionInflict',
  'conditionInflictSpell',
  'conditionInflictLegendary',
  'savingThrowForced',
  'savingThrowForcedSpell',
  'savingThrowForcedLegendary',
];

const READ = [
  'name',
  'source',
  'size',
  'type',
  'alignment',
  'ac',
  'hp',
  'speed',
  'str',
  'dex',
  'con',
  'int',
  'wis',
  'cha',
  'save',
  'skill',
  'senses',
  'passive',
  'languages',
  'cr',
  'resist',
  'immune',
  'vulnerable',
  'conditionImmune',
  'trait',
  'action',
  'reaction',
  'legendary',
  'legendaryActions',
  'legendaryHeader',
  'spellcasting',
  'variant',
  'shortName',
  'isNamedCreature',
  'isNpc',
];

const fail = (creature: { name: string }, what: string): never => {
  throw new Error(`${creature.name}: ${what} the importer doesn't know`);
};

const ABILITIES: readonly Ability[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const upper = (a: Ability) => a.toUpperCase() as Uppercase<Ability>;

function toBonus(creature: FiveToolsCreature, value: string) {
  if (!/^[+-]\d+$/.test(value)) fail(creature, `bonus ${value}`);
  return Number(value);
}

/** XP by challenge rating, SRD 5.1 p. 254 and SRD 5.2.1 p. 258 (the same table). */
export const XP_BY_CR: Readonly<Record<string, number>> = {
  '0': 10,
  '1/8': 25,
  '1/4': 50,
  '1/2': 100,
  '1': 200,
  '2': 450,
  '3': 700,
  '4': 1100,
  '5': 1800,
  '6': 2300,
  '7': 2900,
  '8': 3900,
  '9': 5000,
  '10': 5900,
  '11': 7200,
  '12': 8400,
  '13': 10000,
  '14': 11500,
  '15': 13000,
  '16': 15000,
  '17': 18000,
  '18': 20000,
  '19': 22000,
  '20': 25000,
  '21': 33000,
  '22': 41000,
  '23': 50000,
  '24': 62000,
  '25': 75000,
  '26': 90000,
  '27': 105000,
  '28': 120000,
  '29': 135000,
  '30': 155000,
};

/** The challenge as a number, to compare: "1/4" → 0.25. */
export function challengeValue(creature: Pick<FiveToolsCreature, 'cr' | 'name'>) {
  if (creature.cr === undefined) return Infinity;
  const cr = typeof creature.cr === 'string' ? creature.cr : creature.cr.cr;
  const [a, b] = cr.split('/').map(Number);
  return b ? a / b : a;
}

const ALIGNMENT_WORDS: Readonly<Record<string, string>> = {
  L: 'lawful',
  N: 'neutral',
  C: 'chaotic',
  G: 'good',
  E: 'evil',
};

/** Sets of codes 5etools uses for "any …" alignments, as the SRD prints them. */
const ALIGNMENT_SETS: Readonly<Record<string, string>> = {
  A: 'any alignment',
  U: 'unaligned',
  'C,E,G,L,NX,NY': 'any alignment',
  'C,E,L,NX,NY': 'any non-good alignment',
  'C,E,G,NX,NY': 'any non-lawful alignment',
  'C,G,L,NX,NY': 'any non-evil alignment',
  'C,E,G,NY': 'any chaotic alignment',
  'E,G,L,NY': 'any lawful alignment',
  'C,E,L,NX': 'any evil alignment',
  'C,G,L,NX': 'any good alignment',
};

function toAlignment(creature: FiveToolsCreature) {
  const codes = creature.alignment ?? fail(creature, 'missing alignment');
  if (codes.some((c) => typeof c !== 'string')) return fail(creature, 'alignment with chances');
  const key = [...(codes as string[])].sort().join(',');
  if (ALIGNMENT_SETS[key]) return ALIGNMENT_SETS[key];
  const words = (codes as string[]).map(
    (c) => ALIGNMENT_WORDS[c] ?? fail(creature, `alignment ${c}`),
  );
  if (words.length === 2 && words[0] === 'neutral' && words[1] === 'neutral') return 'neutral';
  if (words.length > 2) return fail(creature, `alignment ${key}`);
  return words.join(' ');
}

function toArmorClass(creature: FiveToolsCreature): { values: number[]; printed: string } {
  const parts = creature.ac.map((ac) => {
    if (typeof ac === 'number') return { value: ac, text: `${ac}`, braces: false };
    checkFields(ac as object, ['ac', 'from', 'condition', 'braces'], []);
    const from = ac.from?.length ? ` (${ac.from.join(', ')})` : '';
    const condition = ac.condition ? ` ${ac.condition}` : '';
    return { value: ac.ac, text: `${ac.ac}${from}${condition}`, braces: ac.braces === true };
  });
  const printed = parts.reduce(
    (out, part, i) =>
      i === 0 ? part.text : part.braces ? `${out} (${part.text})` : `${out}, ${part.text}`,
    '',
  );
  return { values: parts.map((p) => p.value), printed };
}

const SPEED_MODES = ['walk', 'burrow', 'climb', 'fly', 'swim'] as const;

function toSpeed(creature: FiveToolsCreature): { data: CreatureData['speed']; printed: string } {
  checkFields(creature.speed, [...SPEED_MODES, 'canHover'], []);
  const data: CreatureData['speed'] = {};
  const printed: string[] = [];
  for (const mode of SPEED_MODES) {
    const speed = creature.speed[mode];
    if (speed === undefined) {
      // The SRD prints "0 ft." when the creature has no walking speed (Giant Shark: "0 ft., swim 50 ft.")
      if (mode === 'walk') printed.push('0 ft.');
      continue;
    }
    const value = typeof speed === 'number' ? speed : speed.number;
    const condition = typeof speed === 'number' ? '' : ` ${speed.condition}`;
    data[mode] = value;
    printed.push(`${mode === 'walk' ? '' : `${mode} `}${value} ft.${condition}`);
  }
  if (creature.speed.canHover) data.hover = true;
  return { data, printed: printed.join(', ') };
}

const DAMAGE = new Set<string>(DAMAGE_TYPES);

/** "a", "a and b", "a, b, and c". */
const listOf = (items: string[]) =>
  items.length < 3 ? items.join(' and ') : `${items.slice(0, -1).join(', ')}, and ${items.at(-1)}`;

function toDamage(
  creature: FiveToolsCreature,
  key: 'resist' | 'immune' | 'vulnerable',
): { data?: { always?: DamageType[]; conditional?: DamageType[] }; printed?: string } {
  const entries = creature[key];
  if (!entries?.length) return {};
  const always: DamageType[] = [];
  const conditional: DamageType[] = [];
  const simple: string[] = [];
  const groups: string[] = [];
  const damage = (type: string) =>
    DAMAGE.has(type) ? (type as DamageType) : fail(creature, `${key} ${type}`);
  for (const entry of entries) {
    if (typeof entry === 'string') {
      always.push(damage(entry));
      simple.push(entry);
    } else if ('special' in entry) {
      groups.push(entry.special);
    } else {
      checkFields(entry, [key, 'note', 'preNote', 'cond'], []);
      const types = (entry[key] ?? fail(creature, `${key} group`)).map(damage);
      (entry.cond ? conditional : always).push(...types);
      groups.push(
        [entry.preNote, listOf(types), entry.note].filter((part) => part !== undefined).join(' '),
      );
    }
  }
  const printed = [simple.join(', '), ...groups].filter(Boolean).join('; ');
  // Only `special` entries ("damage from spells"): a printed line, no data
  if (!always.length && !conditional.length) return { printed };
  return {
    data: {
      ...(always.length ? { always } : {}),
      ...(conditional.length ? { conditional } : {}),
    },
    printed,
  };
}

// "blindsight 30 ft. or 10 ft. while deafened (blind beyond this radius)" (Grimlock): the data keeps
// the first distance; the condition is in the printed line
const SENSE =
  /^(blindsight|darkvision|tremorsense|truesight) (\d+) ft\.(?: or \d+ ft\. while \w+)?(?: \(blind beyond this radius\))?$/;

function toSenses(creature: FiveToolsCreature) {
  if (!creature.senses?.length) return {};
  const data: NonNullable<CreatureData['senses']> = {};
  for (const sense of creature.senses) {
    const match = SENSE.exec(sense) ?? fail(creature, `sense "${sense}"`);
    data[match[1] as keyof typeof data] = Number(match[2]);
  }
  return { data, printed: creature.senses.join(', ') };
}

const toSkillKey = (creature: FiveToolsCreature, name: string) => {
  const key = name.toUpperCase().replace(/ /g, '_');
  return (/^[A-Z_]+$/.test(key) ? key : fail(creature, `skill ${name}`)) as SkillKey;
};

function toType(creature: FiveToolsCreature) {
  const type = typeof creature.type === 'string' ? { type: creature.type } : creature.type;
  checkFields(type, ['type', 'tags', 'swarmSize'], []);
  if (!(CREATURE_TYPES as readonly string[]).includes(type.type))
    fail(creature, `type ${type.type}`);
  // A hidden prefix (Drow: "Drow elf") isn't printed: "Medium humanoid (elf)"
  const tags = type.tags?.map((tag) =>
    typeof tag === 'string'
      ? tag
      : tag.prefixHidden
        ? tag.tag
        : fail(creature, 'type tag with prefix'),
  );
  return {
    type: type.type as CreatureData['type'],
    ...(tags?.length ? { tags } : {}),
    ...(type.swarmSize ? { swarmSize: type.swarmSize } : {}),
  };
}

function toChallenge(creature: FiveToolsCreature) {
  if (creature.cr === undefined) return fail(creature, 'missing challenge');
  const cr = typeof creature.cr === 'string' ? { cr: creature.cr } : creature.cr;
  checkFields(cr, ['cr', 'lair', 'coven', 'xp'], []);
  const xp = 'xp' in cr && cr.xp !== undefined ? cr.xp : XP_BY_CR[cr.cr];
  if (xp === undefined) fail(creature, `challenge ${cr.cr}`);
  return {
    challenge: cr.cr,
    xp,
    ...('lair' in cr && cr.lair ? { challengeInLair: cr.lair } : {}),
    ...('coven' in cr && cr.coven ? { challengeInCoven: cr.coven } : {}),
  };
}

const ORDINAL: Readonly<Record<string, string>> = {
  '1': '1st',
  '2': '2nd',
  '3': '3rd',
  '4': '4th',
  '5': '5th',
  '6': '6th',
  '7': '7th',
  '8': '8th',
  '9': '9th',
};

/** A 2014 spellcasting trait as the SRD prints it: the header, then one line per level or use. */
function spellcastingBlock(
  creature: FiveToolsCreature,
  sc: Spellcasting,
): { name: string; entries: Entry[] } {
  checkFields(
    sc,
    [
      'name',
      'type',
      'headerEntries',
      'footerEntries',
      'will',
      'daily',
      'spells',
      'ability',
      'displayAs',
      'hidden',
    ],
    [],
  );
  if (sc.displayAs && sc.displayAs !== 'trait')
    fail(creature, `spellcasting shown as ${sc.displayAs}`);
  // `hidden`: lists the block names in its header and the SRD doesn't print as a line (the
  // mephits' "Innate Spellcasting (1/Day)")
  const hidden = new Set(sc.hidden ?? []);
  for (const part of hidden)
    if (part !== 'will' && part !== 'daily') fail(creature, `hidden spellcasting ${part}`);
  const lines: string[] = [];
  if (sc.will && !hidden.has('will')) lines.push(`At will: ${sc.will.join(', ')}`);
  for (const [uses, spells] of Object.entries(hidden.has('daily') ? {} : (sc.daily ?? {}))) {
    const match = /^(\d)(e?)$/.exec(uses) ?? fail(creature, `daily ${uses}`);
    lines.push(`${match[1]}/day${match[2] ? ' each' : ''}: ${spells.join(', ')}`);
  }
  for (const [level, { slots, lower, spells }] of Object.entries(sc.spells ?? {})) {
    if (level === '0') lines.push(`Cantrips (at will): ${spells.join(', ')}`);
    else {
      const range = lower ? `${ORDINAL[lower]}-${ORDINAL[level]}` : ORDINAL[level];
      lines.push(`${range} level (${slots} slot${slots === 1 ? '' : 's'}): ${spells.join(', ')}`);
    }
  }
  return {
    name: sc.name,
    entries: [...(sc.headerEntries ?? []), ...lines, ...(sc.footerEntries ?? [])],
  };
}

const toBlocks = (
  blocks: Block[] | undefined,
  fix: (name: string, text: string) => string,
  rename: (name: string) => string,
) =>
  blocks?.length
    ? {
        blocks: blocks.map((b) => {
          checkFields(b as object, ['name', 'entries'], []);
          return { name: rename(b.name), description: fix(b.name, renderSrd(b.entries)) };
        }),
      }
    : {};

/**
 * Where the 5etools text isn't the SRD's, by creature and block (`<creature>:<block>`), found by
 * comparing every line with the SRD PDFs. Stops when a `from` is no longer in the text.
 */
const SRD_FIXES: Readonly<Record<CreatureBook, SrdFixes>> = {
  'srd-5.1': {
    // p. 396
    'Bandit:Light Crossbow': [{ from: 'range 80/320 ft.', to: 'range 80 ft./320 ft.' }],
    // p. 375
    'Giant Fire Beetle:Illumination': [
      { from: 'an additional 10 ft..', to: 'an additional 10 feet.' },
    ],
    // p. 321: the SRD keeps the text before the Monster Manual errata
    'Harpy:Luring Song': [
      {
        from: 'by the most direct route. It',
        to: 'by the most direct route, trying to get within 5 feet. It',
      },
      {
        from: "a target can repeat the saving throw. A creature can also repeat the saving throw at the end of each of its turns. If a creature's saving throw is successful",
        to: 'the target can repeat the saving throw. A charmed target can also repeat the saving throw at the end of each of its turns. If the saving throw is successful',
      },
    ],
    // p. 378: 5etools leaves out the box's second sentence
    'Giant Rat:variant:Diseased Giant Rats': [
      {
        from: 'spread with their bites.\n',
        to: 'spread with their bites. A diseased giant rat has a challenge rating of 1/8 (25 XP) and the following action instead of its normal bite attack.\n',
      },
    ],
    // p. 277
    'Imp:Invisibility': [{ from: 'until it attacks, or until', to: 'until it attacks or until' }],
    // p. 344: the stealth bonus is in the Skills line, not in the trait
    'Shadow:Shadow Stealth': [{ from: ' Its stealth bonus is also improved to +6.', to: '' }],
  },
  'srd-5.2': {},
};

type FieldFix = {
  [K in keyof FiveToolsCreature]-?: {
    field: K;
    from: FiveToolsCreature[K];
    to: FiveToolsCreature[K];
  };
}[keyof FiveToolsCreature];

/**
 * Where a 5etools field isn't what the SRD prints, mostly the Monster Manual errata the SRD doesn't
 * have. The field as 5etools has it (`from`) and as the SRD prints it (`to`); the import stops when
 * the field is no longer `from`.
 */
const SRD_FIELD_FIXES: Readonly<Record<CreatureBook, Readonly<Record<string, FieldFix[]>>>> = {
  'srd-5.1': {
    // p. 305: "Hit Points 26 (4d8 + 8)"
    Duergar: [
      {
        field: 'hp',
        from: { average: 26, formula: '4d8 + 4' },
        to: { average: 26, formula: '4d8 + 8' },
      },
    ],
    // p. 277: "Tiny fiend (devil, shapechanger)"; "...from nonmagical attacks that aren't silvered"
    Imp: [
      {
        field: 'type',
        from: { type: 'fiend', tags: ['devil'] },
        to: { type: 'fiend', tags: ['devil', 'shapechanger'] },
      },
      {
        field: 'resist',
        from: [
          'cold',
          {
            resist: ['bludgeoning', 'piercing', 'slashing'],
            note: 'from nonmagical attacks not made with silvered weapons',
            cond: true,
          },
        ],
        to: [
          'cold',
          {
            resist: ['bludgeoning', 'piercing', 'slashing'],
            note: "from nonmagical attacks that aren't silvered",
            cond: true,
          },
        ],
      },
    ],
    // p. 273: "Tiny fiend (demon, shapechanger)"
    Quasit: [
      {
        field: 'type',
        from: { type: 'fiend', tags: ['demon'] },
        to: { type: 'fiend', tags: ['demon', 'shapechanger'] },
      },
    ],
    // p. 346: "understands all languages it knew in life but can't speak"
    Skeleton: [
      {
        field: 'languages',
        from: ["understands all languages it spoke in life but can't speak"],
        to: ["understands all languages it knew in life but can't speak"],
      },
    ],
    // p. 356-357: "understands the languages it knew in life but can't speak"
    Zombie: [
      {
        field: 'languages',
        from: ["understands all languages it spoke in life but can't speak"],
        to: ["understands the languages it knew in life but can't speak"],
      },
    ],
  },
  'srd-5.2': {},
};

/**
 * Block names the SRD prints otherwise (`<creature>:<block>`), checked like `SRD_FIXES`.
 */
const SRD_NAME_FIXES: Readonly<Record<CreatureBook, Readonly<Record<string, string>>>> = {
  'srd-5.1': {
    // p. 273
    'Quasit:Claw (Bite in Beast Form)': 'Claws (Bite in Beast Form)',
  },
  'srd-5.2': {},
};

/**
 * Creatures the SRD doesn't print as a stat block of their own but as a variant box of another
 * ("Variant: Insect Swarms", SRD 5.1 p. 390-391): 5etools builds their block from the base
 * creature and the box. Each one was checked against both in the PDF (decision 4 of the plan).
 */
const VARIANT_OF: Readonly<Record<CreatureBook, Readonly<Record<string, string>>>> = {
  'srd-5.1': {
    'Swarm of Beetles': 'Swarm of Insects',
    'Swarm of Centipedes': 'Swarm of Insects',
    'Swarm of Spiders': 'Swarm of Insects',
    'Swarm of Wasps': 'Swarm of Insects',
  },
  'srd-5.2': {},
};

/**
 * The variant boxes of the Monster Manual, by name: whether the SRD prints the box (its text is
 * imported) or not (it's a paid book's, and left out). A box in neither list stops the import, so
 * each one is checked in the PDF before it comes in (decision 4 of the plan).
 */
const SRD_VARIANTS: Readonly<
  Record<CreatureBook, Readonly<Record<string, 'printed' | 'not in the SRD'>>>
> = {
  'srd-5.1': {
    // p. 378
    'Customizing Dragons': 'not in the SRD',
    'Diseased Giant Rats': 'printed',
    'Drow Magic Armor and Weapons': 'not in the SRD',
    'Giant Lizard Traits': 'not in the SRD',
    'Imp Familiar': 'not in the SRD',
    'Pseudodragon Familiar': 'not in the SRD',
    'Psychic Gray Ooze': 'not in the SRD',
    'Quasit Familiar': 'not in the SRD',
    'Satyr Pipes': 'not in the SRD',
    'Summon Mephits (1/Day)': 'not in the SRD',
    'Warhorse Armor': 'not in the SRD',
  },
  'srd-5.2': {},
};

function toVariants(
  creature: FiveToolsCreature,
  book: CreatureBook,
  fix: (name: string, text: string) => string,
) {
  const printed = (creature.variant ?? []).filter((variant) => {
    // `_version`: 5etools builds a stat block of its own from the box (`_versions`)
    checkFields(variant, ['type', 'name', 'entries'], ['source', 'page', '_version']);
    if (variant.type !== 'variant' && variant.type !== 'inset')
      fail(creature, `variant box ${variant.type}`);
    const status =
      SRD_VARIANTS[book][variant.name] ?? fail(creature, `variant box "${variant.name}"`);
    return status === 'printed';
  });
  return printed.length
    ? printed.map((v) => ({
        name: v.name,
        description: fix(`variant:${v.name}`, renderSrd(v.entries)),
      }))
    : undefined;
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function withFieldFixes(creature: FiveToolsCreature, book: CreatureBook): FiveToolsCreature {
  const fixes = SRD_FIELD_FIXES[book][creature.name] ?? [];
  return fixes.reduce((out, { field, from, to }) => {
    if (!sameJson(out[field], from))
      fail(creature, `${field} is no longer the one the SRD fix replaces`);
    return { ...out, [field]: to };
  }, creature);
}

/** Fix keys whose creature the import didn't see: 5etools renamed or dropped it. */
export const unusedSrdFixes = (book: CreatureBook, seen: string[]) => {
  const names = new Set(seen);
  return [
    ...Object.keys(SRD_FIXES[book]),
    ...Object.keys(SRD_NAME_FIXES[book]),
    ...Object.keys(SRD_FIELD_FIXES[book]),
    ...Object.keys(VARIANT_OF[book]),
    ...Object.values(VARIANT_OF[book]),
  ].filter((key) => !names.has(key.split(':')[0]));
};

export function toCreature(
  source: FiveToolsCreature,
  book: CreatureBook,
): { data: CreatureData; text: CreatureText } {
  checkFields(source, READ, IGNORED);
  const creature = withFieldFixes(source, book);
  if (creature.legendary || creature.legendaryHeader || creature.legendaryActions)
    fail(creature, 'legendary actions (part 2 of the plan)');
  if (creature.size.length !== 1 && book === 'srd-5.1') fail(creature, 'more than one size');

  const abilities = Object.fromEntries(
    ABILITIES.map((a) => [upper(a), creature[a] ?? fail(creature, `missing ${a}`)]),
  ) as CreatureData['abilities'];
  if (!('average' in creature.hp)) return fail(creature, 'special hit points');
  const ac = toArmorClass(creature);
  const speed = toSpeed(creature);
  const senses = toSenses(creature);
  const resist = toDamage(creature, 'resist');
  const immune = toDamage(creature, 'immune');
  const vulnerable = toDamage(creature, 'vulnerable');
  const used = new Set<string>();
  const fix = (name: string, text: string) => {
    used.add(`${creature.name}:${name}`);
    return applySrdFixes(SRD_FIXES[book], `${creature.name}:${name}`, text);
  };

  const spellcasting = (creature.spellcasting ?? []).map((sc) => spellcastingBlock(creature, sc));
  const rename = (name: string) => {
    used.add(`${creature.name}:${name}`);
    return SRD_NAME_FIXES[book][`${creature.name}:${name}`] ?? name;
  };
  const traits = toBlocks([...(creature.trait ?? []), ...spellcasting], fix, rename).blocks;
  const actions = toBlocks(creature.action, fix, rename).blocks;
  const reactions = toBlocks(creature.reaction, fix, rename).blocks;
  const variantOf = VARIANT_OF[book][creature.name];
  const variants = toVariants(creature, book, fix);

  const data: CreatureData = {
    id: contentIdFromName(creature.name),
    size: creature.size,
    ...(variantOf ? { variantOf: contentIdFromName(variantOf) } : {}),
    ...toType(creature),
    armorClass: ac.values,
    hitPoints: { average: creature.hp.average, formula: creature.hp.formula },
    speed: speed.data,
    abilities,
    ...(creature.save
      ? {
          savingThrows: Object.fromEntries(
            Object.entries(creature.save).map(([a, v]) => [
              upper(a as Ability),
              toBonus(creature, v as string),
            ]),
          ),
        }
      : {}),
    ...(creature.skill
      ? {
          skills: Object.fromEntries(
            Object.entries(creature.skill).map(([s, v]) => [
              toSkillKey(creature, s),
              toBonus(creature, v),
            ]),
          ),
        }
      : {}),
    ...(senses.data ? { senses: senses.data } : {}),
    passivePerception: creature.passive,
    ...(vulnerable.data ? { damageVulnerabilities: vulnerable.data } : {}),
    ...(resist.data ? { damageResistances: resist.data } : {}),
    ...(immune.data ? { damageImmunities: immune.data } : {}),
    ...(creature.conditionImmune?.length
      ? {
          conditionImmunities: creature.conditionImmune.map((c) =>
            typeof c === 'string'
              ? contentIdFromName(c)
              : fail(creature, 'condition immunity group'),
          ),
        }
      : {}),
    ...toChallenge(creature),
  };
  const text: CreatureText = {
    name: creature.name,
    alignment: toAlignment(creature),
    armorClass: ac.printed,
    speed: speed.printed,
    ...(senses.printed ? { senses: senses.printed } : {}),
    ...(creature.languages?.length ? { languages: creature.languages.join(', ') } : {}),
    ...(vulnerable.printed ? { damageVulnerabilities: vulnerable.printed } : {}),
    ...(resist.printed ? { damageResistances: resist.printed } : {}),
    ...(immune.printed ? { damageImmunities: immune.printed } : {}),
    ...(creature.conditionImmune?.length
      ? { conditionImmunities: creature.conditionImmune.join(', ') }
      : {}),
    ...(traits ? { traits } : {}),
    ...(actions ? { actions } : {}),
    ...(reactions ? { reactions } : {}),
    ...(variants ? { variants } : {}),
  };
  // A fix whose block 5etools renamed or dropped would do nothing: stop instead
  const missed = [...Object.keys(SRD_FIXES[book]), ...Object.keys(SRD_NAME_FIXES[book])].filter(
    (key) => key.startsWith(`${creature.name}:`) && !used.has(key),
  );
  if (missed.length) fail(creature, `blocks of the SRD fixes (${missed.join(', ')})`);
  return { data, text };
}
