import { contentIdFromName, itemKey } from '@shared/content/content-key';
import type { SkillKey } from '@shared/systems/dnd5e/constants/skill';
import {
  CREATURE_SIZES,
  CREATURE_TYPES,
  type CreatureData,
  type CreatureText,
  type CreatureType,
  DAMAGE_TYPES,
  type DamageType,
} from '@shared/systems/dnd5e/content/creature.schema';

import { type SrdFixes, applySrdFixes, checkFields, renderSrd, toGm } from './5etools-common';
import type { Entry } from './5etools-spells';

/*
 * Converts the 5etools bestiary (data/bestiary/bestiary-*.json) to the content format. Only the
 * fields the conversion reads are typed; any other field, and any shape of a field the conversion
 * doesn't know, stops the import (plan 2026-12-08-criaturas-em-arquivo: fail closed).
 */

type Size = (typeof CREATURE_SIZES)[number];
type Ability = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';

type Ac =
  | number
  | { ac: number; from?: string[]; condition?: string; braces?: boolean }
  /** A summoned creature's formula ("10 + 1 per spell level", SRD 5.2.1). */
  | { special: string };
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
  /** 2024 uses the SRD 5.2.1 prints only in the block's name ("Recharge 5–6", "1/Day"). */
  recharge?: Record<string, string[]>;
  restLong?: Record<string, string[]>;
  legendary?: Record<string, string[]>;
}

export interface FiveToolsCreature extends Partial<Record<Ability, number>> {
  name: string;
  source: string;
  size: Size[];
  type:
    | string
    | {
        /** One type, or the choice the SRD 5.2.1 prints ("Celestial, Fey, or Fiend (Your Choice)"). */
        type: string | { choose: string[] };
        tags?: (string | { tag: string; prefix?: string; prefixHidden?: boolean })[];
        swarmSize?: Size;
      };
  alignment?: (string | { alignment: string[]; chance?: number; note?: string })[];
  ac: Ac[];
  hp: { average: number; formula: string } | { special: string };
  speed: Partial<Record<'walk' | 'burrow' | 'climb' | 'fly' | 'swim', Speed>> & {
    canHover?: boolean;
    /** SRD 5.2.1 Swarm of Insects: "Climb or Fly 20 ft. (GM's choice)". */
    choose?: { from: string[]; amount: number; note: string };
    /** SRD 5.2.1 lycanthropes: another speed in another form ("40 ft. (bear form only)"). */
    alternate?: Partial<Record<'walk' | 'burrow' | 'climb' | 'fly' | 'swim', Speed[]>>;
  };
  save?: Partial<Record<Ability, string>>;
  skill?: Record<string, string>;
  senses?: string[];
  passive: number;
  languages?: string[];
  /** Missing for the Avatar of Death, which has no challenge. */
  cr?: string | { cr: string; lair?: string; coven?: string; xp?: number; xpLair?: number };
  /** 2024: initiative with proficiency (`proficiency: 2` adds twice the proficiency bonus). */
  initiative?: { proficiency: number };
  /** 2024: "PB equals your Proficiency Bonus", for the creatures a spell summons. */
  pbNote?: string;
  /** 2024: the items the block prints under Gear (`light crossbow|xphb`). */
  gear?: (string | { item: string; quantity: number })[];
  resist?: DamageEntry[];
  immune?: DamageEntry[];
  vulnerable?: DamageEntry[];
  conditionImmune?: string[];
  trait?: Block[];
  action?: Block[];
  reaction?: Block[];
  bonus?: Block[];
  legendary?: Block[];
  legendaryActions?: number;
  /** 2024: legendary action uses in the lair ("3 (4 in Lair)"). */
  legendaryActionsLair?: number;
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

/**
 * Stat blocks the SRD prints that 5etools doesn't mark as SRD, as `<name>|<source>`: the SRD 5.1
 * prints the Giant Fly under the Figurine of Wondrous Power (p. 222), with no challenge line.
 */
const SRD_UNMARKED: Readonly<Record<CreatureBook, readonly string[]>> = {
  'srd-5.1': ['Giant Fly|DMG'],
  'srd-5.2': [],
};

export const isSrdCreature = (
  creature: { source: string; name?: unknown } & Record<string, unknown>,
  book: CreatureBook,
) =>
  (BOOKS[book].sources as readonly string[]).includes(creature.source) &&
  (creature[BOOKS[book].flag] === true ||
    SRD_UNMARKED[book].includes(`${String(creature.name)}|${creature.source}`));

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
  'treasure',
  'summonedBySpell',
  'summonedBySpellLevel',
  'foundryTokenScale',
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
  'bonus',
  'legendary',
  'legendaryActions',
  'legendaryActionsLair',
  'initiative',
  'pbNote',
  'gear',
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

/** The SRD 5.2.1 prints stat words with a capital: "Lawful Evil", "Swim 40 ft.", "Cold, Lightning". */
const capitalized = (text: string) =>
  text.replace(
    /(^|[ ,;(])([a-z])/g,
    (_, before: string, letter: string) => `${before}${letter.toUpperCase()}`,
  );

const printedFor = (book: CreatureBook) => (word: string) =>
  book === 'srd-5.2' ? capitalized(word) : word;

function toBonus(creature: FiveToolsCreature, value: string) {
  if (!/^[+-]\d+$/.test(value)) fail(creature, `bonus ${value}`);
  return Number(value);
}

/** XP by challenge rating, SRD 5.1 p. 254 and SRD 5.2.1 p. 258 (the same table). */
const XP_BY_CR: Readonly<Record<string, number>> = {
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

function alignmentOf(creature: FiveToolsCreature, codes: string[]) {
  const key = [...codes].sort().join(',');
  if (ALIGNMENT_SETS[key]) return ALIGNMENT_SETS[key];
  const words = codes.map((c) => ALIGNMENT_WORDS[c] ?? fail(creature, `alignment ${c}`));
  if (words.length === 2 && words[0] === 'neutral' && words[1] === 'neutral') return 'neutral';
  if (words.length > 2) return fail(creature, `alignment ${key}`);
  return words.join(' ');
}

function toAlignment(creature: FiveToolsCreature, book: CreatureBook) {
  return printedFor(book)(alignmentLine(creature));
}

function alignmentLine(creature: FiveToolsCreature) {
  const codes = creature.alignment ?? fail(creature, 'missing alignment');
  if (codes.every((c) => typeof c === 'string')) return alignmentOf(creature, codes as string[]);
  // "neutral good (50%) or neutral evil (50%)" (Cloud Giant)
  return codes
    .map((c) => {
      if (typeof c === 'string') return fail(creature, 'alignment mixing chances and codes');
      checkFields(c, ['alignment', 'chance'], []);
      if (c.chance === undefined) fail(creature, 'alignment without its chance');
      return `${alignmentOf(creature, c.alignment)} (${c.chance}%)`;
    })
    .join(' or ');
}

function toArmorClass(creature: FiveToolsCreature): { values: number[]; printed: string } {
  const [first] = creature.ac;
  // A summoned creature's formula ("10 + 1 per spell level"): no number to keep
  if (typeof first === 'object' && 'special' in first) {
    if (creature.ac.length !== 1) fail(creature, 'armor class formula with other values');
    return { values: [], printed: first.special };
  }
  const parts = creature.ac.map((ac) => {
    if (typeof ac === 'number') return { value: ac, text: `${ac}`, braces: false };
    if ('special' in ac) return fail(creature, 'armor class formula with other values');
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

function toSpeed(
  creature: FiveToolsCreature,
  book: CreatureBook,
): { data: CreatureData['speed']; printed: string } {
  checkFields(
    { name: creature.name, ...creature.speed },
    ['name', ...SPEED_MODES, 'canHover', 'choose', 'alternate'],
    [],
  );
  const { alternate = {} } = creature.speed;
  // Shapes only the SRD 5.2.1 prints: a new 5etools shape in the 5.1 still stops the import
  if (book !== 'srd-5.2' && (creature.speed.alternate || creature.speed.choose))
    fail(creature, 'speed choice or alternate speed');
  checkFields({ name: creature.name, ...alternate }, ['name', ...SPEED_MODES], []);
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
    printed.push(`${mode === 'walk' ? '' : `${printedFor(book)(mode)} `}${value} ft.${condition}`);
    // The data keeps the usual speed; the other form's is only printed, right after it
    for (const other of alternate[mode] ?? []) {
      if (typeof other === 'number') fail(creature, 'alternate speed without its form');
      else printed.push(`${other.number} ft. ${other.condition}`);
    }
  }
  const { choose } = creature.speed;
  if (choose) {
    checkFields({ name: creature.name, ...choose }, ['name', 'from', 'amount', 'note'], []);
    const modes = choose.from.map((mode) =>
      (SPEED_MODES as readonly string[]).includes(mode) && mode !== 'walk'
        ? (mode as Exclude<(typeof SPEED_MODES)[number], 'walk'>)
        : fail(creature, `speed choice ${mode}`),
    );
    data.choice = { modes, value: choose.amount };
    const note = toGm(choose.note);
    printed.push(`${modes.map(printedFor(book)).join(' or ')} ${choose.amount} ft. ${note}`);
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
  book: CreatureBook,
): { data?: { always?: DamageType[]; conditional?: DamageType[] }; printed?: string } {
  const entries = creature[key];
  if (!entries?.length) return {};
  const always: DamageType[] = [];
  const conditional: DamageType[] = [];
  const simple: string[] = [];
  const groups: string[] = [];
  const damage = (type: string) =>
    DAMAGE.has(type) ? (type as DamageType) : fail(creature, `${key} ${type}`);
  const word = printedFor(book);
  for (const entry of entries) {
    if (typeof entry === 'string') {
      always.push(damage(entry));
      simple.push(word(entry));
    } else if ('special' in entry) {
      groups.push(entry.special);
    } else {
      checkFields(entry, [key, 'note', 'preNote', 'cond'], []);
      const types = (entry[key] ?? fail(creature, `${key} group`)).map(damage);
      (entry.cond ? conditional : always).push(...types);
      groups.push(
        [entry.preNote, listOf(types.map(word)), entry.note]
          .filter((part) => part !== undefined)
          .join(' '),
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

// "blindsight 30 ft. or 10 ft. while deafened (blind beyond this radius)" (Grimlock), "darkvision 60
// ft. (rat form only)" (Wererat), "Darkvision 120 ft. (unimpeded by magical Darkness)" (SRD 5.2.1
// devils): the data keeps the first distance; the condition is in the printed line
const SENSE =
  /^(blindsight|darkvision|tremorsense|truesight) (\d+) ft\.(?: or \d+ ft\. while \w+)?(?: \((?:blind beyond this radius|\w+ form only|unimpeded by magical \{@variantrule Darkness\|XPHB\})\))?$/i;

function toSenses(creature: FiveToolsCreature) {
  if (!creature.senses?.length) return {};
  const data: NonNullable<CreatureData['senses']> = {};
  for (const sense of creature.senses) {
    const match = SENSE.exec(sense) ?? fail(creature, `sense "${sense}"`);
    data[match[1].toLowerCase() as keyof typeof data] = Number(match[2]);
  }
  return { data, printed: creature.senses.join(', ') };
}

const toSkillKey = (creature: FiveToolsCreature, name: string) => {
  const key = name.toUpperCase().replace(/ /g, '_');
  return (/^[A-Z_]+$/.test(key) ? key : fail(creature, `skill ${name}`)) as SkillKey;
};

const creatureType = (creature: FiveToolsCreature, type: string) =>
  (CREATURE_TYPES as readonly string[]).includes(type)
    ? (type as CreatureType)
    : fail(creature, `type ${type}`);

function toType(creature: FiveToolsCreature) {
  const type = typeof creature.type === 'string' ? { type: creature.type } : creature.type;
  checkFields(type, ['type', 'tags', 'swarmSize'], []);
  const kind =
    typeof type.type === 'string'
      ? { type: creatureType(creature, type.type) }
      : (checkFields({ name: creature.name, ...type.type }, ['name', 'choose'], []),
        { typeChoices: type.type.choose.map((t) => creatureType(creature, t)) });
  // A hidden prefix (Drow: "Drow elf") isn't printed: "Medium humanoid (elf)"
  const tags = type.tags?.map((tag) =>
    typeof tag === 'string'
      ? tag
      : tag.prefixHidden
        ? tag.tag
        : fail(creature, 'type tag with prefix'),
  );
  return {
    ...kind,
    ...(tags?.length ? { tags } : {}),
    ...(type.swarmSize ? { swarmSize: type.swarmSize } : {}),
  };
}

/**
 * The SRD 5.1 prints no coven challenge: it comes from the Monster Manual's "Hag Covens" box,
 * which the SRD leaves out (`SRD_VARIANTS`).
 */
/**
 * The SRD 5.1 Avatar of Death (p. 218, under the Deck of Many Things) prints "Challenge — (0 XP)"
 * and its hit points in words.
 */
/**
 * The SRD 5.2.1 prints "CR None (XP 0; …)" for the Avatar of Death and the creatures a spell
 * summons (Animated Object…), whose hit points depend on the spell.
 */
const NO_CHALLENGE: Readonly<Record<CreatureBook, ReadonlySet<string>>> = {
  // The Giant Fly's block (p. 222) prints no challenge either
  'srd-5.1': new Set(['Avatar of Death', 'Giant Fly']),
  'srd-5.2': new Set([
    'Animated Object',
    'Avatar of Death',
    'Draconic Spirit',
    'Giant Insect',
    'Otherworldly Steed',
  ]),
};

function toChallenge(creature: FiveToolsCreature, book: CreatureBook) {
  if (creature.cr === undefined)
    return NO_CHALLENGE[book].has(creature.name) ? { xp: 0 } : fail(creature, 'missing challenge');
  const cr = typeof creature.cr === 'string' ? { cr: creature.cr } : creature.cr;
  checkFields(cr, ['cr', 'lair', 'coven', 'xp', 'xpLair'], []);
  const xp = 'xp' in cr && cr.xp !== undefined ? cr.xp : XP_BY_CR[cr.cr];
  if (xp === undefined) fail(creature, `challenge ${cr.cr}`);
  return {
    challenge: cr.cr,
    xp,
    ...('lair' in cr && cr.lair ? { challengeInLair: cr.lair } : {}),
    ...('xpLair' in cr && cr.xpLair ? { xpInLair: cr.xpLair } : {}),
    ...('coven' in cr && cr.coven && book !== 'srd-5.1' ? { challengeInCoven: cr.coven } : {}),
  };
}

type ConditionEntry = string | { conditionImmune: string[]; note: string; cond: true };

/**
 * Condition ids the creature is always immune to, and the printed line. An immunity with a condition
 * ("Charmed (with Mind Blank)", SRD 5.2.1 Archmage) is only printed: the data lists what always holds.
 */
function toConditionImmunities(
  creature: FiveToolsCreature,
  book: CreatureBook,
): { data?: string[]; printed?: string } {
  const entries = (creature.conditionImmune ?? []) as ConditionEntry[];
  if (!entries.length) return {};
  const word = printedFor(book);
  const always: string[] = [];
  const printed = entries.map((entry) => {
    if (typeof entry === 'string') {
      always.push(contentIdFromName(entry));
      return word(entry);
    }
    checkFields({ name: creature.name, ...entry }, ['name', 'conditionImmune', 'note', 'cond'], []);
    if (entry.cond !== true || book !== 'srd-5.2') fail(creature, 'condition immunity group');
    return `${entry.conditionImmune.map(word).join(', ')} ${entry.note}`;
  });
  return { ...(always.length ? { data: always } : {}), printed: printed.join(', ') };
}

/** Proficiency bonus by challenge rating (SRD 5.2.1 p. 258): +2 up to CR 4, then +1 every 4. */
const proficiencyBonus = (challenge: string) => {
  const [a, b] = challenge.split('/').map(Number);
  const value = b ? a / b : a;
  return 2 + Math.floor((Math.max(value, 1) - 1) / 4);
};

/**
 * The SRD 5.2.1 initiative: the Dexterity modifier, plus the proficiency bonus once or twice when the
 * block says so. The creatures a spell summons print none (their numbers come from the caster).
 */
function toInitiative(creature: FiveToolsCreature, book: CreatureBook) {
  if (book !== 'srd-5.2' || creature.source === 'XPHB') {
    if (creature.initiative) fail(creature, 'initiative where the SRD prints none');
    return undefined;
  }
  const dex = Math.floor(((creature.dex ?? fail(creature, 'missing dex')) - 10) / 2);
  if (!creature.initiative) return dex;
  checkFields(creature.initiative as object, ['proficiency'], []);
  const cr = typeof creature.cr === 'string' ? creature.cr : creature.cr?.cr;
  if (cr === undefined) return fail(creature, 'initiative with proficiency and no challenge');
  return dex + creature.initiative.proficiency * proficiencyBonus(cr);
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

type BlockKind = 'trait' | 'action' | 'bonus' | 'reaction' | 'legendary';

const HIDEABLE = new Set(['will', 'daily', 'recharge', 'restLong', 'legendary']);

/**
 * A spellcasting block as the SRD prints it: the header, then one line per level or use. The SRD
 * 5.1 prints it as a trait ("At will:", "1/day each:"); the SRD 5.2.1 among the actions, bonus
 * actions, reactions or legendary actions (`displayAs`), with "At Will:" and "1/Day Each:".
 */
function spellcastingBlock(
  creature: FiveToolsCreature,
  sc: Spellcasting,
  book: CreatureBook,
): { name: string; entries: Entry[]; kind: BlockKind } {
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
      'recharge',
      'restLong',
      'legendary',
    ],
    [],
  );
  const kind = (sc.displayAs ?? 'trait') as BlockKind;
  const kinds: readonly string[] =
    book === 'srd-5.1' ? ['trait'] : ['trait', 'action', 'bonus', 'reaction', 'legendary'];
  if (!kinds.includes(kind)) fail(creature, `spellcasting shown as ${sc.displayAs}`);
  // `hidden`: lists the block names in its header and the SRD doesn't print as a line (the
  // mephits' "Sleep (1/Day)"); the uses are in the block's name
  const hidden = new Set(sc.hidden ?? []);
  for (const part of hidden) if (!HIDEABLE.has(part)) fail(creature, `hidden spellcasting ${part}`);
  for (const part of ['recharge', 'restLong', 'legendary'] as const)
    if (sc[part] && !hidden.has(part)) fail(creature, `spellcasting ${part} printed as a line`);
  const modern = book === 'srd-5.2';
  const lines: string[] = [];
  if (sc.will && !hidden.has('will'))
    lines.push(`${modern ? 'At Will' : 'At will'}: ${sc.will.join(', ')}`);
  for (const [uses, spells] of Object.entries(hidden.has('daily') ? {} : (sc.daily ?? {}))) {
    const match = /^(\d)(e?)$/.exec(uses) ?? fail(creature, `daily ${uses}`);
    const each = match[2] ? (modern ? ' Each' : ' each') : '';
    lines.push(`${match[1]}/${modern ? 'Day' : 'day'}${each}: ${spells.join(', ')}`);
  }
  for (const [level, { slots, lower, spells }] of Object.entries(sc.spells ?? {})) {
    if (modern) fail(creature, 'spell slots');
    if (level === '0') lines.push(`Cantrips (at will): ${spells.join(', ')}`);
    else {
      const range = lower ? `${ORDINAL[lower]}-${ORDINAL[level]}` : ORDINAL[level];
      lines.push(`${range} level (${slots} slot${slots === 1 ? '' : 's'}): ${spells.join(', ')}`);
    }
  }
  return {
    name: sc.name,
    entries: [...(sc.headerEntries ?? []), ...lines, ...(sc.footerEntries ?? [])],
    kind,
  };
}

/**
 * Gear the SRD 5.2.1 names as a group, not as one item: "Holy Symbol" is an Amulet, an Emblem or a
 * Reliquary (p. 97). The Gear line prints it; the data has no item to point to.
 */
const GEAR_GROUPS: Readonly<Record<string, string>> = { 'holy symbol|xphb': 'Holy Symbol' };

/**
 * "Javelins (6)": the SRD 5.2.1 Gear line names a stack in the plural. Every stack it prints is a
 * weapon with a plain "-s" plural; any other name stops the import instead of guessing.
 */
function plural(creature: FiveToolsCreature, name: string) {
  return !/(?:s|x|z|ch|sh|[^aeiou]y|f|fe)$/i.test(name) && !/armor/i.test(name)
    ? `${name}s`
    : fail(creature, `the plural of "${name}"`);
}

/** "Javelins (6)": the SRD 5.2.1 Gear line names a stack in the plural with its count. */
function toGear(
  creature: FiveToolsCreature,
  items: ReadonlyMap<string, string> | undefined,
): { data?: { item: string; quantity?: number }[]; printed: string } | undefined {
  if (!creature.gear?.length) return undefined;
  const entries = creature.gear.map((gear) => {
    const { item, quantity } = typeof gear === 'string' ? { item: gear, quantity: 1 } : gear;
    if (typeof gear === 'object')
      checkFields({ name: creature.name, ...gear }, ['name', 'item', 'quantity'], []);
    const group = GEAR_GROUPS[item];
    if (group) {
      if (quantity > 1) fail(creature, `gear ${item} with a quantity`);
      return { data: undefined, printed: group };
    }
    const match = /^(.+)\|xphb$/.exec(item) ?? fail(creature, `gear ${item}`);
    const id = contentIdFromName(match[1]);
    const name = items?.get(id) ?? fail(creature, `gear ${item}, not an SRD 5.2 item`);
    return {
      data: { item: itemKey('srd-5.2', id), ...(quantity > 1 ? { quantity } : {}) },
      printed: quantity > 1 ? `${plural(creature, name)} (${quantity})` : name,
    };
  });
  const data = entries.flatMap((e) => (e.data ? [e.data] : []));
  return {
    ...(data.length ? { data } : {}),
    printed: entries.map((e) => e.printed).join(', '),
  };
}

const toBlocks = (
  blocks: Block[] | undefined,
  fix: (name: string, text: string) => string,
  rename: (name: string) => string,
  dropped: (name: string) => boolean,
) => {
  const kept = (blocks ?? []).filter((b) => !dropped(b.name));
  return kept.length
    ? {
        blocks: kept.map((b) => {
          checkFields(b as object, ['name', 'entries'], []);
          return { name: rename(b.name), description: fix(b.name, renderSrd(b.entries)) };
        }),
      }
    : {};
};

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
    // p. 279
    'Doppelganger:Ambusher': [
      {
        from: 'any creature it {@status surprised}.',
        to: 'any creature it has {@status surprised}.',
      },
    ],
    // p. 308
    'Ettercap:Web {@recharge 5}': [
      {
        from: 'The effect ends if the webbing is destroyed. The webbing has AC 10, 5 hit points, is vulnerable to fire damage and immune to bludgeoning, poison and psychic damage.',
        to: 'The effect also ends if the webbing is destroyed. The webbing has AC 10, 5 hit points, vulnerability to fire damage, and immunity to bludgeoning, poison, and psychic damage.',
      },
    ],
    // p. 325: the SRD names the spell without its wizard, so it comes first in the line
    'Lich:Spellcasting': [
      {
        from: "{@spell detect thoughts}, {@spell invisibility}, {@spell Melf's acid arrow}, {@spell mirror image}",
        to: '{@spell acid arrow}, {@spell detect thoughts}, {@spell invisibility}, {@spell mirror image}',
      },
    ],
    // p. 302
    'Adult Silver Dragon:Wing Attack (Costs 2 Actions)': [{ from: '{@dc 22}', to: '{@dc 21}' }],
    // p. 310
    'Efreeti:Innate Spellcasting': [
      { from: '3/day each: {@spell enlarge/reduce}', to: '3/day: {@spell enlarge/reduce}' },
    ],
    // p. 378
    'Giant Sea Horse:Charge': [{ from: '{@dc 11}', to: '{@dc 10}' }],
    // p. 343
    'Rust Monster:Rust Metal': [{ from: 'Non magical ammunition', to: 'Nonmagical ammunition' }],
    // p. 344
    'Salamander:Spear': [{ from: 'range 20/60 ft.', to: 'range 20 ft./60 ft.' }],
    // p. 392
    'Weasel:Bite': [{ from: 'reach 5 ft., one creature.', to: 'reach 5 ft., one target.' }],
    // p. 272
    'Marilith:Reactive': [{ from: 'every turn in combat.', to: 'every turn in a combat.' }],
    'Marilith:Multiattack': [
      { from: 'The marilith can make seven attacks:', to: 'The marilith makes seven attacks:' },
    ],
    // p. 340: "+9 to hit" (the Monster Manual errata made it +14)
    'Purple Worm:Bite': [{ from: '{@hit 14}', to: '{@hit 9}' }],
    'Purple Worm:Tail Stinger': [{ from: '{@hit 14}', to: '{@hit 9}' }],
    // p. 328
    // pp. 326-328: the SRD names the curse; 5etools links the Monster Manual's player rule
    ...Object.fromEntries(
      [
        ['Werebear', 'Bite (Bear or Hybrid Form Only)'],
        ['Wereboar', 'Tusks (Boar or Hybrid Form Only)'],
        ['Wererat', 'Bite (Rat or Hybrid Form Only)'],
        ['Weretiger', 'Bite (Tiger or Hybrid Form Only)'],
        ['Werewolf', 'Bite (Wolf or Hybrid Form Only)'],
      ].map(([name, block]) => [
        `${name}:${block}`,
        [
          {
            from: `${name.toLowerCase()} {@variantrule Player Characters as Lycanthropes|MM|lycanthropy}`,
            to: `${name.toLowerCase()} lycanthropy`,
          },
        ],
      ]),
    ),
    'Werewolf:Multiattack (Humanoid or Hybrid Form Only)': [
      {
        from: 'The werewolf makes two attacks: two with its spear (humanoid form) or one with its bite and one with its claws (hybrid form).',
        to: 'The werewolf makes two attacks: one with its bite and one with its claws or spear.',
      },
    ],
    // p. 355
    "Will-o'-Wisp:Variable Illumination": [
      {
        from: 'in a 5 to 20-foot radius and dim light for an additional number of ft. equal',
        to: 'in a 5- to 20-foot radius and dim light for an additional number of feet equal',
      },
    ],
    // p. 277
    'Imp:Invisibility': [{ from: 'until it attacks, or until', to: 'until it attacks or until' }],
    // p. 344: the stealth bonus is in the Skills line, not in the trait
    'Shadow:Shadow Stealth': [{ from: ' Its stealth bonus is also improved to +6.', to: '' }],
  },
  'srd-5.2': {
    // The SRD calls it "Acid Arrow"; "Melf's" is the Player's Handbook name (pp. 264-265)
    ...Object.fromEntries(
      [
        ['Adult Black Dragon', '3'],
        ['Ancient Black Dragon', '4'],
      ].flatMap(([name, level]) => [
        [
          `${name}:Multiattack`,
          [{ from: "{@spell Melf's Acid Arrow|XPHB}", to: '{@spell Acid Arrow|XPHB}' }],
        ],
        [
          `${name}:Spellcasting`,
          [
            {
              from: `{@spell Detect Magic|XPHB}, {@spell Fear|XPHB}, {@spell Melf's Acid Arrow|XPHB} (level ${level} version)`,
              to: `{@spell Acid Arrow|XPHB} (level ${level} version), {@spell Detect Magic|XPHB}, {@spell Fear|XPHB}`,
            },
          ],
        ],
      ]),
    ),
    // p. 264
    'Adult Black Dragon:Pounce': [{ from: 'The dragon can move up', to: 'The dragon moves up' }],
    // p. 109: the Medium or smaller object's damage says its size
    'Animated Object:Slam': [
      {
        from: '{@damage (summonSpellLevel - 4)d4 + 3|1d4 + 3}, ',
        to: '{@damage (summonSpellLevel - 4)d4 + 3|1d4 + 3} (Medium or smaller), ',
      },
    ],
    // p. 260
    'Awakened Tree:Slam': [{ from: '13 ({@damage 2d8 + 4})', to: '14 ({@damage 3d6 + 4})' }],
    'Axe Beak:Beak': [{ from: '5 ({@damage 1d6 + 2})', to: '6 ({@damage 1d8 + 2})' }],
    // p. 262
    'Basilisk:Petrifying Gaze {@recharge 4}': [
      { from: 'its reflection within the', to: 'its reflection in the' },
    ],
    // p. 345
    'Bat:Bite': [{ from: '{@hit 4} to hit,', to: '{@hit 4},' }],
    // Summoned creatures (pp. 131, 135-136, 166): the roll stays, the SRD's words are its display text
    'Draconic Spirit:Rend': [
      {
        from: '{@damage 1d6 + 4 + summonSpellLevel}',
        to: "{@damage 1d6 + 4 + summonSpellLevel|1d6 + 4 + the spell's level}",
      },
    ],
    'Giant Insect:Poison Jab': [
      {
        from: '{@damage 1d6 + 3 + summonSpellLevel}',
        to: "{@damage 1d6 + 3 + summonSpellLevel|1d6 + 3 plus the spell's level}",
      },
    ],
    'Giant Insect:Web Bolt (Spider Only)': [
      {
        from: '{@damage 1d10 + 3 + summonSpellLevel}',
        to: "{@damage 1d10 + 3 + summonSpellLevel|1d10 + 3 plus the spell's level}",
      },
    ],
    'Otherworldly Steed:Otherworldly Slam': [
      {
        from: '{@damage 1d8 + summonSpellLevel}',
        to: "{@damage 1d8 + summonSpellLevel|1d8 plus the spell's level}",
      },
    ],
    'Otherworldly Steed:Healing Touch (Celestial Only; Recharges after a Long Rest)': [
      {
        from: '{@dice 2d8 + summonSpellLevel}',
        to: "{@dice 2d8 + summonSpellLevel|2d8 plus the spell's level}",
      },
    ],
    // p. 300
    'Imp:Shape-Shift': [{ from: 'Its statistics', to: 'Its game statistics' }],
    // p. 301
    'Incubus:Succubus Form': [{ from: "it's wearing", to: 'it is wearing' }],
    // pp. 358-359
    ...Object.fromEntries(
      ['Owl:Flyby', 'Rat:Agile'].map((key) => [
        key,
        [
          {
            from: 'provoke {@action Opportunity Attack|XPHB|Opportunity Attacks}',
            to: 'provoke an {@action Opportunity Attack|XPHB}',
          },
        ],
      ]),
    ),
    // p. 331
    'Succubus:Shape-Shift': [
      {
        from: 'shape-shifts to resemble a Medium or Small Humanoid or back into its true form',
        to: 'shape-shifts into a Medium or Small Humanoid, or it returns to its true form',
      },
      { from: "it's wearing", to: 'it is wearing' },
    ],
  },
};

type FieldFix = {
  [K in keyof FiveToolsCreature]-?: {
    field: K;
    from: FiveToolsCreature[K];
    to: FiveToolsCreature[K];
  };
}[keyof FiveToolsCreature];

/** The lycanthropes' immunity, as the SRD 5.1 prints it (p. 326-328). */
const WERE_IMMUNE: FieldFix = {
  field: 'immune',
  from: [
    {
      immune: ['bludgeoning', 'piercing', 'slashing'],
      note: "from nonmagical attacks that aren't silvered",
      cond: true,
    },
  ],
  to: [
    {
      immune: ['bludgeoning', 'piercing', 'slashing'],
      note: 'from nonmagical attacks not made with silvered weapons',
      cond: true,
    },
  ],
};

/**
 * Where a 5etools field isn't what the SRD prints, mostly the Monster Manual errata the SRD doesn't
 * have. The field as 5etools has it (`from`) and as the SRD prints it (`to`); the import stops when
 * the field is no longer `from`.
 */
const SRD_FIELD_FIXES: Readonly<Record<CreatureBook, Readonly<Record<string, FieldFix[]>>>> = {
  'srd-5.1': {
    // p. 291: "burrow 30 ft."
    'Adult Brass Dragon': [
      {
        field: 'speed',
        from: { walk: 40, burrow: 40, fly: 80 },
        to: { walk: 40, burrow: 30, fly: 80 },
      },
    ],
    // p. 276
    Erinyes: [
      {
        field: 'ac',
        from: [{ ac: 18, from: ['{@item plate armor|phb}'] }],
        to: [{ ac: 18, from: ['plate'] }],
      },
    ],
    // p. 312
    'Fire Giant': [
      {
        field: 'ac',
        from: [{ ac: 18, from: ['{@item plate armor|phb}'] }],
        to: [{ ac: 18, from: ['plate'] }],
      },
    ],
    // p. 400
    Knight: [
      {
        field: 'ac',
        from: [{ ac: 18, from: ['{@item plate armor|phb}'] }],
        to: [{ ac: 18, from: ['plate'] }],
      },
    ],
    // p. 403
    Veteran: [
      {
        field: 'ac',
        from: [{ ac: 17, from: ['{@item splint armor|phb}'] }],
        to: [{ ac: 17, from: ['splint'] }],
      },
    ],
    // p. 375
    'Giant Elk': [
      {
        field: 'languages',
        from: ['Giant Elk', "understands Common, Elvish, Sylvan but can't speak them"],
        to: ['Giant Elk', "understands Common, Elvish, and Sylvan but can't speak them"],
      },
    ],
    // p. 321
    'Half-Red Dragon Veteran': [
      {
        field: 'ac',
        from: [{ ac: 18, from: ['{@item plate armor|phb}'] }],
        to: [{ ac: 18, from: ['plate'] }],
      },
      {
        field: 'skill',
        from: { athletics: '+6', perception: '+3' },
        to: { athletics: '+5', perception: '+2' },
      },
    ],
    // p. 277: the SRD's order
    'Ice Devil': [
      { field: 'immune', from: ['fire', 'poison', 'cold'], to: ['cold', 'fire', 'poison'] },
    ],
    // p. 324
    Kraken: [
      {
        field: 'languages',
        from: [
          'Abyssal',
          'Celestial',
          'Infernal',
          'Primordial',
          "telepathy 120 ft. but can't speak",
        ],
        to: [
          "understands Abyssal, Celestial, Infernal, and Primordial but can't speak",
          'telepathy 120 ft.',
        ],
      },
    ],
    // p. 325
    Lich: [
      {
        field: 'skill',
        from: { arcana: '+19', history: '+12', insight: '+9', perception: '+9' },
        to: { arcana: '+18', history: '+12', insight: '+9', perception: '+9' },
      },
    ],
    // p. 319
    'Night Hag': [
      {
        field: 'skill',
        from: { deception: '+6', insight: '+5', perception: '+5', stealth: '+5' },
        to: { deception: '+7', insight: '+6', perception: '+6', stealth: '+6' },
      },
      {
        field: 'resist',
        from: [
          'cold',
          'fire',
          {
            resist: ['bludgeoning', 'piercing', 'slashing'],
            note: "from nonmagical attacks that aren't silvered",
            cond: true,
          },
        ],
        to: [
          'cold',
          'fire',
          {
            resist: ['bludgeoning', 'piercing', 'slashing'],
            note: 'from nonmagical attacks not made with silvered weapons',
            cond: true,
          },
        ],
      },
    ],
    // p. 401
    Priest: [
      {
        field: 'skill',
        from: { medicine: '+7', persuasion: '+3', religion: '+5' },
        to: { medicine: '+7', persuasion: '+3', religion: '+4' },
      },
    ],
    // p. 349: one block, "Succubus/Incubus"; 5etools' Incubus is the same block (`SAME_BLOCK`)
    Succubus: [{ field: 'name', from: 'Succubus', to: 'Succubus/Incubus' }],
    // p. 326: "in bear and hybrid form"
    Werebear: [
      {
        field: 'ac',
        from: [
          { ac: 10, condition: 'in humanoid form' },
          { ac: 11, from: ['natural armor'], condition: 'in bear or hybrid form' },
        ],
        to: [
          { ac: 10, condition: 'in humanoid form' },
          { ac: 11, from: ['natural armor'], condition: 'in bear and hybrid form' },
        ],
      },
      WERE_IMMUNE,
    ],
    // p. 327-328: "...from nonmagical attacks not made with silvered weapons"
    ...Object.fromEntries(
      ['Wereboar', 'Wererat', 'Weretiger', 'Werewolf'].map((name) => [name, [WERE_IMMUNE]]),
    ),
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
  'srd-5.2': {
    // p. 266: "Languages Blink Dog; understands Elvish and Sylvan but can't speak them"
    'Blink Dog': [
      {
        field: 'languages',
        from: ['Blink Dog', "understands Elvish and Sylvan but can't speak them"],
        to: ["Blink Dog; understands Elvish and Sylvan but can't speak them"],
      },
    ],
    // p. 280: "Large Elemental (Genie), Neutral"
    Djinni: [{ field: 'alignment', from: ['C', 'G'], to: ['N'] }],
    // p. 282: "Medium or Small Humanoid (Druid), Neutral"
    Druid: [{ field: 'type', from: 'humanoid', to: { type: 'humanoid', tags: ['druid'] } }],
    // p. 362: "Dex 11 +0 +2"
    'Swarm of Rats': [{ field: 'save', from: undefined, to: { dex: '+2' } }],
  },
};

/**
 * Block names the SRD prints otherwise (`<creature>:<block>`), checked like `SRD_FIXES`.
 */
const SRD_NAME_FIXES: Readonly<Record<CreatureBook, Readonly<Record<string, string>>>> = {
  'srd-5.1': {
    // p. 273
    'Quasit:Claw (Bite in Beast Form)': 'Claws (Bite in Beast Form)',
    // p. 396
    'Assassin:Sneak Attack (1/Turn)': 'Sneak Attack',
    // p. 317: "Poison Breath (Recharge 6)"
    'Iron Golem:Poison Breath {@recharge 5}': 'Poison Breath {@recharge 6}',
  },
  'srd-5.2': {},
};

/**
 * Blocks 5etools has and the SRD doesn't print (`<creature>:<block>`), left out. The import stops
 * if one of them is no longer there.
 */
const SRD_DROPPED_BLOCKS: Readonly<Record<CreatureBook, readonly string[]>> = {
  'srd-5.1': [
    // p. 218
    'Avatar of Death:Turn Immunity',
    // p. 311
    'Ghast:Turn Defiance',
    // p. 319: the Monster Manual's lore of the hag's items
    'Night Hag:Night Hag Items',
  ],
  'srd-5.2': [],
};

/**
 * 5etools creatures that are the same SRD block as another one (SRD 5.1 p. 349: "Succubus/Incubus"
 * is one block; 5etools has a Succubus and an Incubus). They are left out of the import.
 */
const SAME_BLOCK: Readonly<Record<CreatureBook, Readonly<Record<string, string>>>> = {
  'srd-5.1': { Incubus: 'Succubus' },
  'srd-5.2': {},
};

export const isSameBlockAsAnother = (name: string, book: CreatureBook) => name in SAME_BLOCK[book];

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
    // Checked against the SRD 5.1 PDF on 08/12: it prints only these two boxes ("Variant: Insect
    // Swarms" is `VARIANT_OF`); every other title and first sentence is missing from it
    'Bone Devil Polearm': 'not in the SRD',
    'Customizing Dragons': 'not in the SRD',
    // p. 378
    'Diseased Giant Rats': 'printed',
    'Drider Spellcasting': 'not in the SRD',
    'Drow Magic Armor and Weapons': 'not in the SRD',
    Familiars: 'not in the SRD',
    'Genie Powers': 'not in the SRD',
    'Giant Lizard Traits': 'not in the SRD',
    'Hag Covens': 'not in the SRD',
    'Ice Devil Spear': 'not in the SRD',
    'Imp Familiar': 'not in the SRD',
    'Loathsome Limbs': 'not in the SRD',
    'New Giant Options': 'not in the SRD',
    'Nonhuman Lycanthropes': 'not in the SRD',
    'Pseudodragon Familiar': 'not in the SRD',
    'Psychic Gray Ooze': 'not in the SRD',
    'Quasit Familiar': 'not in the SRD',
    'Rope of Entanglement': 'not in the SRD',
    'Satyr Pipes': 'not in the SRD',
    'Summon Demon (1/Day)': 'not in the SRD',
    'Summon Devil (1/Day)': 'not in the SRD',
    'Summon Mephits (1/Day)': 'not in the SRD',
    'Warhorse Armor': 'not in the SRD',
    'Web Garrote': 'not in the SRD',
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

/**
 * The paragraph the SRD prints before the legendary actions, which 5etools leaves to its renderer:
 * "The dragon can take 3 legendary actions…" (SRD 5.1, every legendary creature). The block names
 * the creature by its kind: "the dragon" for every dragon, "the sphinx" for the sphinxes of both
 * SRDs, "the mummy" for the SRD 5.2.1 Mummy Lord (p. 309).
 */
const SHORT_NAMES: Readonly<Record<CreatureBook, Readonly<Record<string, string>>>> = {
  'srd-5.1': {},
  'srd-5.2': { 'Mummy Lord': 'mummy' },
};

function legendaryIntro(creature: FiveToolsCreature, count: number, book: CreatureBook) {
  const short =
    typeof creature.shortName === 'string'
      ? creature.shortName
      : / Dragon$/.test(creature.name)
        ? 'dragon'
        : /sphinx$|^Sphinx /.test(creature.name)
          ? 'sphinx'
          : (SHORT_NAMES[book][creature.name] ?? creature.name.toLowerCase());
  const it = creature.isNamedCreature ? short : `The ${short}`;
  // SRD 5.2.1: "Legendary Action Uses: 3 (4 in Lair). Immediately after another creature's turn…"
  if (book === 'srd-5.2') {
    const lair = creature.legendaryActionsLair ? ` (${creature.legendaryActionsLair} in Lair)` : '';
    const its = creature.isNamedCreature ? short : `the ${short}`;
    return `Legendary Action Uses: ${count}${lair}. Immediately after another creature's turn, ${its} can expend a use to take one of the following actions. ${it} regains all expended uses at the start of each of its turns.`;
  }
  return `${it} can take ${count} legendary actions, choosing from the options below. Only one legendary action option can be used at a time and only at the end of another creature's turn. ${it} regains spent legendary actions at the start of its turn.`;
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
    ...SRD_DROPPED_BLOCKS[book],
    ...Object.keys(SAME_BLOCK[book]),
    ...Object.values(SAME_BLOCK[book]),
    ...Object.keys(VARIANT_OF[book]),
    ...Object.values(VARIANT_OF[book]),
  ].filter((key) => !names.has(key.split(':')[0]));
};

/**
 * `items`: the English names of the source's items by id, for the SRD 5.2.1 Gear line; a gear item
 * that isn't one of them stops the import.
 */
export function toCreature(
  source: FiveToolsCreature,
  book: CreatureBook,
  items?: ReadonlyMap<string, string>,
): { data: CreatureData; text: CreatureText } {
  checkFields(source, READ, IGNORED);
  const creature = withFieldFixes(source, book);
  if ((creature.legendaryHeader || creature.legendaryActions) && !creature.legendary)
    fail(creature, 'legendary header without legendary actions');
  if (creature.size.length !== 1 && book === 'srd-5.1') fail(creature, 'more than one size');

  const abilities = Object.fromEntries(
    ABILITIES.map((a) => [upper(a), creature[a] ?? fail(creature, `missing ${a}`)]),
  ) as CreatureData['abilities'];
  const hp = creature.hp;
  if (!('average' in hp) && !NO_CHALLENGE[book].has(creature.name))
    fail(creature, 'special hit points');
  if (creature.legendaryActionsLair && !creature.legendary)
    fail(creature, 'legendary uses in lair without legendary actions');
  if (creature.pbNote && !NO_CHALLENGE[book].has(creature.name)) fail(creature, 'pbNote');
  const ac = toArmorClass(creature);
  const speed = toSpeed(creature, book);
  const senses = toSenses(creature);
  const resist = toDamage(creature, 'resist', book);
  const immune = toDamage(creature, 'immune', book);
  const vulnerable = toDamage(creature, 'vulnerable', book);
  const initiative = toInitiative(creature, book);
  const conditionImmune = toConditionImmunities(creature, book);
  const gear = toGear(creature, items);
  if (gear && book !== 'srd-5.2') fail(creature, 'gear');
  const used = new Set<string>();
  const fix = (name: string, text: string) => {
    used.add(`${creature.name}:${name}`);
    // Neither SRD says "DM" (decision 26 of the magic items, plan fechamento-do-srd)
    return toGm(applySrdFixes(SRD_FIXES[book], `${creature.name}:${name}`, text));
  };

  const spellcasting = (creature.spellcasting ?? []).map((sc) =>
    spellcastingBlock(creature, sc, book),
  );
  const cast = (kind: BlockKind) =>
    spellcasting.filter((sc) => sc.kind === kind).map(({ name, entries }) => ({ name, entries }));
  const dropped = (name: string) => {
    const key = `${creature.name}:${name}`;
    if (!SRD_DROPPED_BLOCKS[book].includes(key)) return false;
    used.add(key);
    return true;
  };
  const rename = (name: string) => {
    used.add(`${creature.name}:${name}`);
    return SRD_NAME_FIXES[book][`${creature.name}:${name}`] ?? name;
  };
  const blocksOf = (own: Block[] | undefined, kind: BlockKind) =>
    toBlocks([...(own ?? []), ...cast(kind)], fix, rename, dropped).blocks;
  const traits = blocksOf(creature.trait, 'trait');
  const actions = blocksOf(creature.action, 'action');
  const bonusActions = blocksOf(creature.bonus, 'bonus');
  const reactions = blocksOf(creature.reaction, 'reaction');
  const legendary = blocksOf(creature.legendary, 'legendary');
  const legendaryCount = creature.legendaryActions ?? 3;
  const variantOf = VARIANT_OF[book][creature.name];
  const variants = toVariants(creature, book, fix);

  const data: CreatureData = {
    id: contentIdFromName(creature.name),
    size: creature.size,
    ...(variantOf ? { variantOf: contentIdFromName(variantOf) } : {}),
    ...toType(creature),
    ...(ac.values.length ? { armorClass: ac.values } : {}),
    ...(initiative !== undefined ? { initiative } : {}),
    ...('average' in hp ? { hitPoints: { average: hp.average, formula: hp.formula } } : {}),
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
    ...(conditionImmune.data ? { conditionImmunities: conditionImmune.data } : {}),
    ...toChallenge(creature, book),
    ...(legendary ? { legendaryActions: legendaryCount } : {}),
    ...(legendary && creature.legendaryActionsLair
      ? { legendaryActionsInLair: creature.legendaryActionsLair }
      : {}),
    ...(gear?.data ? { gear: gear.data } : {}),
  };
  const text: CreatureText = {
    name: creature.name,
    alignment: toAlignment(creature, book),
    armorClass: ac.printed,
    speed: speed.printed,
    ...('special' in hp ? { hitPoints: hp.special } : {}),
    ...(creature.pbNote ? { proficiencyBonus: creature.pbNote } : {}),
    ...(gear ? { gear: gear.printed } : {}),
    ...(senses.printed ? { senses: senses.printed } : {}),
    ...(creature.languages?.length ? { languages: creature.languages.join(', ') } : {}),
    ...(vulnerable.printed ? { damageVulnerabilities: vulnerable.printed } : {}),
    ...(resist.printed ? { damageResistances: resist.printed } : {}),
    ...(immune.printed ? { damageImmunities: immune.printed } : {}),
    ...(conditionImmune.printed ? { conditionImmunities: conditionImmune.printed } : {}),
    ...(traits ? { traits } : {}),
    ...(actions ? { actions } : {}),
    ...(bonusActions ? { bonusActions } : {}),
    ...(reactions ? { reactions } : {}),
    ...(legendary
      ? {
          legendaryIntro: creature.legendaryHeader
            ? fix('legendary', renderSrd(creature.legendaryHeader))
            : legendaryIntro(creature, legendaryCount, book),
          legendaryActions: legendary,
        }
      : {}),
    ...(variants ? { variants } : {}),
  };
  // A fix whose block 5etools renamed or dropped would do nothing: stop instead
  const missed = [
    ...Object.keys(SRD_FIXES[book]),
    ...Object.keys(SRD_NAME_FIXES[book]),
    ...SRD_DROPPED_BLOCKS[book],
  ].filter((key) => key.startsWith(`${creature.name}:`) && !used.has(key));
  if (missed.length) fail(creature, `blocks of the SRD fixes (${missed.join(', ')})`);
  return { data, text };
}
