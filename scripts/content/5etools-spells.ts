import { stripTags } from '@shared/content/tags';
import type { SpellMechanics } from '@shared/systems/dnd5e/content/spell-mechanics.schema';
import type { SpellData, SpellText } from '@shared/systems/dnd5e/content/spell.schema';

import { type SrdFixes, applySrdFixes, toGm, unusedFixKeys } from './5etools-common';
import {
  type SpellCoverage,
  type SpellSourceId,
  diceLeftOut,
  hasRollSigns,
  mechanicsFromText,
} from './spell-mechanics';

/*
 * Converts 5etools spells (data/spells/*.json) to the content format (content/dnd5e/<source>/).
 * Only the fields the conversion reads are typed.
 */

export type Entry = string | { type: string; name?: string; [key: string]: unknown };

export interface FiveToolsSpell {
  name: string;
  source: string;
  /** `true`, or the spell's name in the SRD when the book's differs ("Melf's Acid Arrow"). */
  srd52?: boolean | string;
  /** The same for the SRD 5.1, on the 2014 book's spells (spells-phb.json). */
  srd?: boolean | string;
  level: number;
  school: string;
  time: { number: number; unit: string; condition?: string }[];
  range: { type: string; distance?: { type: string; amount?: number } };
  components: { v?: boolean; s?: boolean; m?: string | { text: string; cost?: number } };
  duration: {
    type: string;
    duration?: { type: string; amount?: number };
    concentration?: boolean;
  }[];
  meta?: { ritual?: boolean };
  entries: Entry[];
  entriesHigherLevel?: { type: string; name?: string; entries: Entry[] }[];
  damageInflict?: string[];
  /** `M` or `R`: the spell attacks the text asks for. */
  spellAttack?: string[];
  /** Every save the text mentions, in words: `dexterity`. */
  savingThrow?: string[];
  /** A cantrip's dice by character level; a list when it has two kinds (Toll the Dead). */
  scalingLevelDice?: LevelDice | LevelDice[];
}

interface LevelDice {
  scaling: Record<string, string>;
}

const SCHOOLS: Record<string, string> = {
  A: 'abjuration',
  C: 'conjuration',
  D: 'divination',
  E: 'enchantment',
  V: 'evocation',
  I: 'illusion',
  N: 'necromancy',
  T: 'transmutation',
};

const CASTING_TIMES: Record<string, string> = { bonus: 'bonus_action' };
const POINT_RANGES = new Set(['self', 'touch', 'sight', 'unlimited']);
const DISTANCES: Record<string, string> = { feet: 'feet', miles: 'mile' };
const DURATIONS: Record<string, string> = {
  instant: 'instantaneous',
  permanent: 'special',
  special: 'special',
};

/** The spell's name in the SRD, which can differ from the book's. */
const srdName = (spell: FiveToolsSpell) =>
  typeof spell.srd52 === 'string'
    ? spell.srd52
    : !spell.srd52 && typeof spell.srd === 'string'
      ? spell.srd
      : spell.name;

export const toSpellId = (spell: FiveToolsSpell) =>
  srdName(spell)
    .toLowerCase()
    .replace(/'/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

function extraCastingTimesOf(extraTimes: FiveToolsSpell['time']) {
  if (!extraTimes.length) return {};
  return {
    extraCastingTimes: extraTimes.map((extra) => ({
      castingTime: CASTING_TIMES[extra.unit] ?? extra.unit,
      castingValue: extra.number,
    })),
  };
}

function triggerOf(spell: FiveToolsSpell) {
  const condition = spell.time[0].condition;
  return condition ? { trigger: condition } : {};
}

/** Range: a distance, a named one (touch, self…), or an area around the caster, which is "self". */
function toRange({ type, distance }: FiveToolsSpell['range']) {
  if (type === 'point' && distance) {
    if (POINT_RANGES.has(distance.type)) return { rangeUnit: distance.type, rangeValue: null };
    const unit = DISTANCES[distance.type];
    if (unit) return { rangeUnit: unit, rangeValue: distance.amount ?? null };
  }
  if (type === 'special') return { rangeUnit: 'special', rangeValue: null };
  return { rangeUnit: 'self', rangeValue: null };
}

function toDuration([duration]: FiveToolsSpell['duration']) {
  if (duration.type === 'timed' && duration.duration) {
    return {
      durationUnit: duration.duration.type,
      durationValue: duration.duration.amount ?? null,
    };
  }
  return { durationUnit: DURATIONS[duration.type] ?? 'special', durationValue: null };
}

/**
 * Rules data. `previous` is the same spell in the SRD 5.1, whose look (category, background) and
 * damage type are ours and carry over; a new spell gets the look 5.1 spells with or without
 * damage have.
 */
export function toSpellData(
  spell: FiveToolsSpell,
  classes: string[],
  previous?: SpellData,
): SpellData {
  const [time, ...extraTimes] = spell.time;
  const { m } = spell.components;
  const damage = spell.damageInflict ?? [];
  // 5etools lists every damage a spell mentions, in alphabetical order (Web: the burning webs →
  // fire). Ours is the spell's main damage, curated for 5.1: a 5.1 spell without one stays without
  const damageType = !previous
    ? (damage[0] ?? null)
    : previous.damageType && !damage.includes(previous.damageType)
      ? (damage[0] ?? null)
      : previous.damageType;

  return {
    id: toSpellId(spell),
    level: spell.level,
    school: SCHOOLS[spell.school],
    classes,
    components: [
      ...(spell.components.v ? (['V'] as const) : []),
      ...(spell.components.s ? (['S'] as const) : []),
      ...(m ? (['M'] as const) : []),
    ],
    castingTime: CASTING_TIMES[time.unit] ?? time.unit,
    castingValue: time.number,
    ...extraCastingTimesOf(extraTimes),
    ...toRange(spell.range),
    ...toDuration(spell.duration),
    concentration: spell.duration.some((d) => d.concentration),
    ritual: Boolean(spell.meta?.ritual),
    isScaling: false,
    // 5etools prices in copper pieces
    materialCost: typeof m === 'object' && m.cost ? Math.floor(m.cost / 100) : 0,
    damageType,
    spellCategory: previous?.spellCategory ?? 'utility',
    bgStyleId: previous?.bgStyleId ?? (damageType ? 'grid-mesh' : 'dots-space'),
  };
}

/**
 * A table cell: a text, a number, or an object with the row's roll and, sometimes, its own text (the Deck of
 * Illusions' "Ace of hearts"). Stops on any other cell.
 */
function renderCell(cell: Entry | number): string {
  if (typeof cell === 'string') return cell;
  // The books' tables write some numbers as numbers (Cover: AC bonus 2)
  if (typeof cell === 'number') return String(cell);
  if (cell.type !== 'cell') throw new Error(`table cell the importer doesn't know: ${cell.type}`);
  if (cell.entry !== undefined) return renderEntry(cell.entry as Entry).join(' ');
  const roll = cell.roll as { exact?: number; min?: number; max?: number } | undefined;
  if (roll?.exact !== undefined) return String(roll.exact);
  if (roll?.min !== undefined && roll.max !== undefined) return `${roll.min}–${roll.max}`;
  throw new Error(`table cell the importer doesn't know: ${JSON.stringify(cell)}`);
}

function renderEntry(entry: Entry): string[] {
  if (typeof entry === 'string') return [entry];
  // A list `item` has one `entry` (the backgrounds' "Skill Proficiencies:" lines); blocks have `entries`
  const children =
    (entry.entries as Entry[] | undefined) ?? (entry.entry ? [entry.entry as Entry] : []);
  switch (entry.type) {
    case 'list':
      return (entry.items as Entry[]).map((item) => `• ${renderEntry(item).join(' ')}`);
    case 'table': {
      // The books indent some rows (`{ type: 'row', row: [...] }`, Ale under Food, Drink, and Lodging)
      const rows = [
        entry.colLabels as Entry[] | undefined,
        ...(entry.rows as (Entry[] | { type: 'row'; row: Entry[] })[]).map((row) =>
          Array.isArray(row) ? row : row.row,
        ),
      ];
      const lines = rows
        .filter((row) => row !== undefined)
        .map((row) => row.map(renderCell).join(' | '));
      // Spells name their tables ("consult the Prismatic Rays table")
      return entry.caption ? [entry.caption as string, ...lines] : lines;
    }
    default: {
      // `entries`, `item`…: a titled block, the title in front of its first paragraph
      const lines = children.flatMap(renderEntry);
      // A title that already ends in punctuation ("Equipment:") keeps it instead of a period
      const title =
        entry.name && (/[.:!?]$/.test(entry.name as string) ? entry.name : `${entry.name}.`);
      if (title && lines.length) lines[0] = `${title} ${lines[0]}`;
      return lines;
    }
  }
}

/** Text with its 5etools tags, one paragraph per line, as the SRD 5.1 texts are. */
export const renderEntries = (entries: Entry[]) => entries.flatMap(renderEntry).join('\n');

/** Capitalizes the first letter, unless a tag starts the text (its display text is not ours to change). */
const sentence = (text: string) => {
  const capitalized = text.startsWith('{') ? text : text.charAt(0).toUpperCase() + text.slice(1);
  return /[.!?]$/.test(capitalized) ? capitalized : `${capitalized}.`;
};

/**
 * Where the 5etools text of an SRD 5.2 spell isn't the SRD 5.2.1's, by `<field>:<name>`: the Monster
 * Manual where the SRD says "Monsters", and a species the SRD leaves out. Each `from` was compared
 * with the PDF; if 5etools stops having one, the import stops.
 */
const SRD_FIXES: SrdFixes = {
  // p. 112: "…the Awakened Shrub or Awakened Tree in “Monsters.”"
  'description:Awaken': [{ from: 'in the {@book Monster Manual|XMM}.', to: 'in “Monsters.”' }],
  // p. 121: "(see “Monsters” for its stat block)" and "See “Monsters” for these stat blocks."
  'description:Create Undead': [
    { from: '(see the {@book Monster Manual|XMM} for', to: '(see “Monsters” for' },
  ],
  'higherLevel:Create Undead': [
    { from: 'See the {@book Monster Manual|XMM} for', to: 'See “Monsters” for' },
  ],
  // p. 158: the table's first row is "Roll again."; the SRD has no Aasimar
  'description:Reincarnate': [{ from: '1 | {@race Aasimar|XPHB}', to: '1 | Roll again.' }],
};

const srdText = (field: 'description' | 'higherLevel', name: string, text: string) =>
  toGm(applySrdFixes(SRD_FIXES, `${field}:${name}`, text));

/** Fix keys of spells the import didn't see: 5etools renamed or dropped them. */
export const unusedSrdFixes = (names: string[]) =>
  unusedFixKeys(
    SRD_FIXES,
    names.flatMap((name) => [`description:${name}`, `higherLevel:${name}`]),
  );

export function toSpellText(spell: FiveToolsSpell): SpellText {
  const { m } = spell.components;
  const material = typeof m === 'object' ? m.text : m;
  // The higher-level block's title ("Using a Higher-Level Spell Slot") is the card's own label
  const higherLevel = spell.entriesHigherLevel
    ?.flatMap((block) => block.entries.flatMap(renderEntry))
    .join('\n');

  return {
    name: srdName(spell),
    description: srdText('description', spell.name, renderEntries(spell.entries)),
    ...(higherLevel ? { higherLevel: srdText('higherLevel', spell.name, higherLevel) } : {}),
    ...(material ? { material: sentence(material) } : {}),
    ...triggerOf(spell),
  };
}

/**
 * What the 2014 spells (SRD 5.1, converted from another source before 5etools) still lack: the
 * other casting times and the reaction's or bonus action's trigger.
 */
export function extrasOf(
  spell: FiveToolsSpell,
): Pick<SpellData, 'extraCastingTimes'> & Pick<SpellText, 'trigger'> {
  return { ...extraCastingTimesOf(spell.time.slice(1)), ...triggerOf(spell) };
}

/**
 * Marks that 5etools lacks or has wrong, by `<source>:<id>`, each read in the SRD PDF, which says what
 * the text (and the block) says.
 */
const WRONG_MARKS: Readonly<Record<string, readonly string[]>> = {
  // SRD 5.2.1 p. 118: "you can make one melee spell attack against a creature within 5 feet of it"
  'srd-5.2:conjure-fey': ['attack'],
  // p. 141-142: "2d10 Bludgeoning damage", "increases by 1d10"; the mark's base is the 2014 2d8
  'srd-5.2:ice-storm': ['slot growth'],
};

/**
 * Where 5etools' own marks say something else than the block read out of the text: a second reading
 * by someone else, the only one that tells two growths in a sentence apart (Wall of Ice).
 */
function disagreements(spell: FiveToolsSpell, { attack, save, effects }: SpellMechanics) {
  const found: string[] = [];
  const attacks = (spell.spellAttack ?? []).map((code) => (code === 'M' ? 'melee' : 'ranged'));
  if (attack ? !attacks.includes(attack) : attacks.length > 0) found.push('attack');
  const saves = (spell.savingThrow ?? []).map((name) => name.slice(0, 3).toUpperCase());
  if (save && !saves.includes(save.ability)) found.push('save');

  const compact = (formula: string) => formula.replace(/\s/g, '');
  // {@scaledamage 8d6|3-9|1d6}: the base, the slots it is for, and what each step adds
  const steps = [
    ...JSON.stringify(spell.entriesHigherLevel ?? []).matchAll(
      /\{@scale(?:damage|dice) ([^|}]+)\|([^|}]+)\|([^|}]+)/g,
    ),
  ].map(([, base, slots, add]) => ({ base, every: slots.includes(',') ? 2 : 1, add }));
  for (const effect of effects) {
    const { formula, scaling } = effect;
    if (effect.kind === 'damage' && !spell.damageInflict?.includes(effect.damageType)) {
      found.push('damage type');
    }
    if (scaling?.by === 'slot' && /d/.test(scaling.add)) {
      // "4d4 acid and 2d4 later": a base names every line it raises ("2d8;4d6")
      const same = steps.find(({ base }) =>
        base.split(';').some((part) => compact(formula).startsWith(compact(part))),
      );
      if (same?.add !== scaling.add || same.every !== scaling.every) found.push('slot growth');
    }
    if (scaling?.by === 'character') {
      const { scaling: at } = [spell.scalingLevelDice ?? []].flat()[0] ?? { scaling: {} };
      const own = { '1': formula, ...scaling.at };
      if (Object.entries(own).some(([level, dice]) => at[level] !== dice)) {
        found.push('cantrip growth');
      }
    }
  }
  return found;
}

/**
 * The spell's `mechanics` (R401), or nothing when the text has no roll or the coverage file says why
 * it is left out. Stops on a spell in neither state, and where the text and the marks disagree.
 */
export function toSpellMechanics(
  source: SpellSourceId,
  spell: FiveToolsSpell,
  { leftOut }: SpellCoverage[SpellSourceId],
): { mechanics?: SpellMechanics } {
  const id = toSpellId(spell);
  const higherLevel = (spell.entriesHigherLevel ?? []).flatMap(({ entries }) => entries);
  const text = stripTags(renderEntries([...spell.entries, ...higherLevel]));
  if (id in leftOut || !hasRollSigns(text)) return {};
  const mechanics = mechanicsFromText(source, { id, level: spell.level }, text);
  const wrong = [
    ...disagreements(spell, mechanics).filter(
      (mark) => !WRONG_MARKS[`${source}:${id}`]?.includes(mark),
    ),
    ...diceLeftOut(source, id, mechanics, text).map((dice) => `${dice} not in the block`),
  ];
  if (wrong.length) throw new Error(`${source} ${id}: ${wrong.join(', ')}`);
  return { mechanics };
}

/**
 * Spells whose curated damage type (carried over from the 5.1 files) names damage the SRD text
 * doesn't have: Ray of Enfeeblement only halves the target's weapon damage.
 */
const NO_DAMAGE_TYPE: readonly string[] = ['srd-5.1:ray-of-enfeeblement'];

/**
 * The spell's main damage type, kept in step with its `mechanics`: the type of the first damage
 * line when the block has one and the curated type isn't any of them, none for a spell in
 * `NO_DAMAGE_TYPE`, and the curated one otherwise (a spell whose damage is only later or
 * conditional has no damage line, and keeps its type).
 */
export function mainDamageType(
  source: SpellSourceId,
  id: string,
  current: SpellData['damageType'],
  mechanics: SpellMechanics | undefined,
): SpellData['damageType'] {
  if (NO_DAMAGE_TYPE.includes(`${source}:${id}`)) return null;
  const types = (mechanics?.effects ?? []).flatMap((effect) =>
    effect.kind === 'damage' ? [effect.damageType] : [],
  );
  if (types.length === 0 || (current && (types as string[]).includes(current))) return current;
  return types[0];
}
