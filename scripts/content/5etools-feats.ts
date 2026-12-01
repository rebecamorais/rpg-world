import { contentIdFromName } from '@shared/content/content-key';
import type { FeatData, FeatText } from '@shared/systems/dnd5e/content/feat.schema';

import { type Entry, renderEntries } from './5etools-spells';

/*
 * Converts 5etools feats (data/feats.json) to the content format: the SRD 5.1 feat (PHB) and the
 * SRD 5.2 feats (XPHB). Only the fields the conversion reads are typed; any other field stops the
 * import, so nothing is lost without anyone noticing.
 */

type FiveToolsAbility = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';

interface Prerequisite {
  level?: number;
  ability?: Partial<Record<FiveToolsAbility, number>>[];
  feature?: string[];
  spellcasting2020?: boolean;
}

interface AbilityEntry {
  choose: { from: FiveToolsAbility[]; amount?: number; count?: number };
  max?: number;
  hidden?: boolean;
}

export interface FiveToolsFeat {
  name: string;
  source: string;
  srd?: boolean;
  srd52?: boolean;
  category?: string;
  prerequisite?: Prerequisite[];
  repeatable?: boolean;
  ability?: AbilityEntry[];
  additionalSpells?: { name: string }[];
  skillToolLanguageProficiencies?: { choose: { from: string[]; count: number }[] }[];
  entries: Entry[];
}

const BOOKS = {
  'srd-5.1': { source: 'PHB', flag: 'srd' },
  'srd-5.2': { source: 'XPHB', flag: 'srd52' },
} as const;

export type FeatBook = keyof typeof BOOKS;

/** Fields read by `toFeat`, and fields left out on purpose (their content is in the text). */
const READ = new Set([
  'name',
  'source',
  'srd',
  'srd52',
  'category',
  'prerequisite',
  'repeatable',
  'ability',
  'additionalSpells',
  'skillToolLanguageProficiencies',
  'entries',
]);
const IGNORED = new Set([
  'page',
  'basicRules2024',
  'reprintedAs',
  'hasFluffImages',
  // "You can take this feat more than once" is already in `repeatable`
  'repeatableHidden',
  // Boon of Truesight's 60 feet, in the text
  'senses',
  // Magic Initiate per spell list: the same text with the list's name; the lists are in `spellLists`
  '_versions',
]);

const CATEGORIES: Record<string, NonNullable<FeatData['category']>> = {
  O: 'origin',
  G: 'general',
  FS: 'fighting-style',
  EB: 'epic-boon',
};

const PROFICIENCY_KINDS: Record<string, 'skill' | 'tool'> = { anySkill: 'skill', anyTool: 'tool' };

const ALL_ABILITIES: FiveToolsAbility[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

export const isSrdFeat = (feat: FiveToolsFeat, book: FeatBook) =>
  feat.source === BOOKS[book].source && feat[BOOKS[book].flag] === true;

const known = <T>(map: Record<string, T>, key: string, what: string): T => {
  if (!Object.hasOwn(map, key)) throw new Error(`Unknown ${what} "${key}"`);
  return map[key];
};

type Ability = NonNullable<FeatData['abilityIncrease']>['from'][number];
const upper = (ability: FiveToolsAbility) => ability.toUpperCase() as Ability;

/**
 * 5etools lists alternatives (Grappler 2024: level 4 and Strength 13, or level 4 and Dexterity 13).
 * They only differ in the ability, so they become one level and a list of minimums.
 */
function toPrerequisite(name: string, alternatives: Prerequisite[] | undefined) {
  if (!alternatives?.length) return undefined;
  for (const key of alternatives.flatMap(Object.keys))
    if (!['level', 'ability', 'feature', 'spellcasting2020'].includes(key))
      throw new Error(`${name}: prerequisite the importer doesn't know: ${key}`);
  const levels = new Set(alternatives.map((alt) => alt.level));
  const features = new Set(alternatives.map((alt) => alt.feature?.join()));
  const spellcasting = new Set(alternatives.map((alt) => alt.spellcasting2020));
  // An alternative with no ability next to one with an ability would make the minimum required
  const withAbility = new Set(alternatives.map((alt) => Boolean(alt.ability?.length)));
  if (levels.size > 1 || features.size > 1 || spellcasting.size > 1 || withAbility.size > 1)
    throw new Error(`${name}: prerequisite alternatives that differ in more than the ability`);
  const [first] = alternatives;
  if ((first.feature?.length ?? 0) > 1) throw new Error(`${name}: more than one feature required`);
  const abilities = alternatives.flatMap((alt) =>
    (alt.ability ?? []).map((minimums) =>
      Object.fromEntries(
        Object.entries(minimums).map(([ability, value]) => [
          upper(ability as FiveToolsAbility),
          value,
        ]),
      ),
    ),
  );
  return {
    ...(first.level && { level: first.level }),
    ...(abilities.length && { abilities }),
    ...(first.feature && { feature: contentIdFromName(first.feature[0]) }),
    ...(first.spellcasting2020 && { spellcasting: true as const }),
  };
}

/**
 * The 2024 feats give +1 to one ability up to 20, or 30 for Epic Boons. Ability Score Improvement
 * is the one exception: two hidden alternatives, +2 to one or +1 to two.
 */
function toAbilityIncrease(name: string, entries: AbilityEntry[] | undefined) {
  if (!entries?.length) return undefined;
  // A fixed increase (`con: 1`) next to the choice, or instead of it, would be lost
  const unknownKey = entries
    .flatMap(Object.keys)
    .find((key) => !['choose', 'max', 'hidden'].includes(key));
  if (unknownKey || entries.some((entry) => !entry.choose))
    throw new Error(
      `${name}: ability increase the importer doesn't know: ${unknownKey ?? 'no choice'}`,
    );
  const isSplit =
    entries.length === 2 &&
    entries.every((entry) => entry.hidden && entry.choose.from.length === ALL_ABILITIES.length) &&
    entries[0].choose.amount === 2 &&
    entries[1].choose.count === 2;
  if (isSplit) return { from: ALL_ABILITIES.map(upper), max: 20, split: true as const };
  const [entry, ...rest] = entries;
  const { from, amount, count } = entry.choose;
  if (rest.length || entry.hidden || (amount ?? 1) !== 1 || (count ?? 1) !== 1)
    throw new Error(`${name}: ability increase the importer doesn't know`);
  return { from: from.map(upper), max: entry.max ?? 20 };
}

function toSpellLists(name: string, lists: FiveToolsFeat['additionalSpells']) {
  if (!lists?.length) return undefined;
  return lists.map((list) => {
    const match = /^(\w+) Spells$/.exec(list.name);
    if (!match) throw new Error(`${name}: spell list the importer doesn't know: ${list.name}`);
    return contentIdFromName(match[1]);
  });
}

function toProficiencyChoice(
  name: string,
  entries: FiveToolsFeat['skillToolLanguageProficiencies'],
) {
  if (!entries?.length) return undefined;
  const [entry, ...rest] = entries;
  // A fixed proficiency next to the choice (`athletics: true`) would be lost
  const fixed = Object.keys(entry).filter((key) => key !== 'choose');
  if (fixed.length) throw new Error(`${name}: proficiencies the importer doesn't know: ${fixed}`);
  const [choice, ...more] = entry.choose;
  if (rest.length || more.length) throw new Error(`${name}: proficiency choice with alternatives`);
  return {
    count: choice.count,
    from: choice.from.map((kind) => known(PROFICIENCY_KINDS, kind, 'proficiency kind')),
  };
}

/** A feat, as rules data and English text. */
export function toFeat(feat: FiveToolsFeat): { data: FeatData; text: FeatText } {
  const unknown = Object.keys(feat).filter((key) => !READ.has(key) && !IGNORED.has(key));
  if (unknown.length) throw new Error(`${feat.name}: fields the importer doesn't know: ${unknown}`);

  const prerequisite = toPrerequisite(feat.name, feat.prerequisite);
  const abilityIncrease = toAbilityIncrease(feat.name, feat.ability);
  const spellLists = toSpellLists(feat.name, feat.additionalSpells);
  const proficiencyChoice = toProficiencyChoice(feat.name, feat.skillToolLanguageProficiencies);
  return {
    data: {
      id: contentIdFromName(feat.name),
      ...(feat.category && { category: known(CATEGORIES, feat.category, 'feat category') }),
      ...(prerequisite && { prerequisite }),
      ...(feat.repeatable && { repeatable: true as const }),
      ...(abilityIncrease && { abilityIncrease }),
      ...(spellLists && { spellLists }),
      ...(proficiencyChoice && { proficiencyChoice }),
    },
    text: { name: feat.name, description: renderEntries(feat.entries) },
  };
}
