import { contentIdFromName } from '@shared/content/content-key';
import { SKILL_KEYS, type SkillKey } from '@shared/systems/dnd5e/constants/skill';
import type {
  OptionalFeatureData,
  OptionalFeatureText,
} from '@shared/systems/dnd5e/content/optional-feature.schema';

import { type Entry, renderEntries } from './5etools-spells';

/*
 * Converts 5etools optional features (data/optionalfeatures.json) to the content format: Eldritch
 * Invocations, Metamagic, and in the SRD 5.1 also Fighting Styles and Pact Boons. Only the fields
 * the conversion reads are typed; any other field stops the import, so nothing is lost without
 * anyone noticing.
 */

/** A spell 5etools lets the player pick, by filter; it stays in the text. */
interface SpellChoice {
  choose: string;
  entry?: string;
  entrySummary?: string;
  count?: number;
}

type SpellRef = string | SpellChoice;

interface Prerequisite {
  level?: { level: number; class: { name: string; source?: string; visibleStats?: boolean } };
  pact?: string;
  spell?: SpellRef[];
  optionalfeature?: string[];
}

/** `innate._`: at will (a list), once per long rest (`daily.1e`) or only as a ritual. */
type InnateSpells = SpellRef[] | { daily?: { '1e': SpellRef[] }; ritual?: SpellRef[] };

interface AdditionalSpells {
  ability?: string;
  innate?: { _: InnateSpells };
  known?: { _: SpellRef[] };
  prepared?: { _: SpellRef[] };
}

interface Consumes {
  name: string;
  amount?: number;
  amountMin?: number;
  amountMax?: number;
}

export interface FiveToolsOptionalFeature {
  name: string;
  source: string;
  srd?: boolean;
  srd52?: boolean;
  featureType: string[];
  prerequisite?: Prerequisite[];
  additionalSpells?: AdditionalSpells[];
  consumes?: Consumes;
  skillProficiencies?: Record<string, boolean>[];
  featProgression?: { name: string; category: string[]; progression: Record<string, number> }[];
  entries: Entry[];
}

const BOOKS = {
  'srd-5.1': { source: 'PHB', flag: 'srd' },
  'srd-5.2': { source: 'XPHB', flag: 'srd52' },
} as const;

export type OptionalFeatureBook = keyof typeof BOOKS;

/** Fields read by `toOptionalFeature`, and fields left out on purpose. */
const READ = new Set([
  'name',
  'source',
  'srd',
  'srd52',
  'featureType',
  'prerequisite',
  'additionalSpells',
  'consumes',
  'skillProficiencies',
  'featProgression',
  'entries',
]);
const IGNORED = new Set([
  'page',
  'reprintedAs',
  'otherSources',
  // Witch Sight's 30 feet of Truesight, in the text
  'senses',
]);

const PACTS = { Blade: 'blade', Chain: 'chain', Tome: 'tome' } as const;

export const isSrdOptionalFeature = (
  feature: FiveToolsOptionalFeature,
  book: OptionalFeatureBook,
) => feature.source === BOOKS[book].source && feature[BOOKS[book].flag] === true;

/** "pact of the blade|xphb" or "eldritch blast#c" → `pact-of-the-blade`, `eldritch-blast`. */
const idFromRef = (ref: string) => contentIdFromName(ref.split(/[|#]/)[0]);

/**
 * 5.2's "a Warlock cantrip that deals damage" is a filter, not a spell: it becomes `cantrip`. The
 * filter with `spell attack` is the one that needs an attack roll.
 */
function toCantrip(name: string, choice: SpellChoice) {
  if (choice.choose === 'level=0|class=Warlock') return 'damage' as const;
  if (choice.choose === 'level=0|class=Warlock|spell attack=m;r;o') return 'attack-roll' as const;
  throw new Error(`${name}: spell prerequisite the importer doesn't know: ${choice.choose}`);
}

function toPrerequisite(name: string, alternatives: Prerequisite[] | undefined) {
  if (!alternatives?.length) return undefined;
  if (alternatives.length > 1) throw new Error(`${name}: prerequisite alternatives`);
  const [prerequisite] = alternatives;
  const unknown = Object.keys(prerequisite).filter(
    (key) => !['level', 'pact', 'spell', 'optionalfeature'].includes(key),
  );
  if (unknown.length)
    throw new Error(`${name}: prerequisite the importer doesn't know: ${unknown}`);
  const { level, pact, spell, optionalfeature } = prerequisite;
  if (level && level.class.name !== 'Warlock')
    throw new Error(`${name}: prerequisite level in a class other than Warlock`);
  if (pact && !Object.hasOwn(PACTS, pact))
    throw new Error(`${name}: prerequisite pact the importer doesn't know: ${pact}`);
  if ((spell?.length ?? 0) > 1 || (optionalfeature?.length ?? 0) > 1)
    throw new Error(`${name}: prerequisite with more than one spell or option`);
  const [required] = spell ?? [];
  return {
    ...(level && { level: level.level }),
    ...(pact && { pact: PACTS[pact as keyof typeof PACTS] }),
    ...(optionalfeature && { invocation: idFromRef(optionalfeature[0]) }),
    ...(typeof required === 'string' && { spell: idFromRef(required) }),
    ...(required && typeof required !== 'string' && { cantrip: toCantrip(name, required) }),
  };
}

type GrantedSpell = NonNullable<OptionalFeatureData['spells']>[number];

/** Fixed spells only; a `choose` is the player's pick and stays in the text. */
const fixed = (refs: SpellRef[], extra: Omit<GrantedSpell, 'id'> = {}): GrantedSpell[] =>
  refs.filter((ref) => typeof ref === 'string').map((ref) => ({ id: idFromRef(ref), ...extra }));

function toSpells(name: string, entries: AdditionalSpells[] | undefined) {
  if (!entries?.length) return undefined;
  if (entries.length > 1) throw new Error(`${name}: spells with alternatives`);
  const [entry] = entries;
  const unknown = Object.keys(entry).filter(
    (key) => !['ability', 'innate', 'known', 'prepared'].includes(key),
  );
  if (unknown.length) throw new Error(`${name}: spells the importer doesn't know: ${unknown}`);
  // A fixed spell in known/prepared would be lost: only the player's picks may be there
  for (const refs of [entry.known?._, entry.prepared?._])
    if (refs?.some((ref) => typeof ref === 'string'))
      throw new Error(`${name}: fixed known or prepared spells the importer doesn't know`);

  const innate = entry.innate?._;
  let spells: GrantedSpell[] = [];
  if (Array.isArray(innate)) spells = fixed(innate);
  else if (innate) {
    const unknownInnate = Object.keys(innate).filter((key) => !['daily', 'ritual'].includes(key));
    const unknownDaily = Object.keys(innate.daily ?? {}).filter((key) => key !== '1e');
    if (unknownInnate.length || unknownDaily.length)
      throw new Error(
        `${name}: spells the importer doesn't know: ${[...unknownInnate, ...unknownDaily]}`,
      );
    spells = [
      ...fixed(innate.daily?.['1e'] ?? [], { daily: 1 }),
      ...fixed(innate.ritual ?? [], { ritual: true }),
    ];
  }
  return spells.length ? spells : undefined;
}

function toCost(name: string, consumes: Consumes | undefined) {
  if (!consumes) return undefined;
  const unknown = Object.keys(consumes).filter(
    (key) => !['name', 'amount', 'amountMin', 'amountMax'].includes(key),
  );
  if (consumes.name !== 'Sorcery Point' || unknown.length)
    throw new Error(`${name}: cost the importer doesn't know: ${consumes.name} ${unknown}`);
  // Twinned Spell 2014: as many points as the spell's level (1 for a cantrip)
  if (consumes.amountMin !== undefined || consumes.amountMax !== undefined) {
    if (consumes.amountMin !== 1 || consumes.amountMax !== 9 || consumes.amount !== undefined)
      throw new Error(`${name}: cost range the importer doesn't know`);
    return { sorceryPoints: 'spell-level' as const };
  }
  return { sorceryPoints: consumes.amount ?? 1 };
}

function toSkills(name: string, entries: FiveToolsOptionalFeature['skillProficiencies']) {
  if (!entries?.length) return undefined;
  if (entries.length > 1) throw new Error(`${name}: skill proficiencies with alternatives`);
  return Object.entries(entries[0]).map(([key, value]) => {
    const skill = key.toUpperCase().replace(/ /g, '_') as SkillKey;
    if (value !== true || !SKILL_KEYS.includes(skill))
      throw new Error(`${name}: skill proficiency the importer doesn't know: ${key}`);
    return skill;
  });
}

function toFeatChoice(name: string, entries: FiveToolsOptionalFeature['featProgression']) {
  if (!entries?.length) return undefined;
  const [entry, ...rest] = entries;
  const isOneOrigin =
    !rest.length &&
    entry.category.join() === 'O' &&
    JSON.stringify(entry.progression) === JSON.stringify({ '*': 1 });
  if (!isOneOrigin) throw new Error(`${name}: feat progression the importer doesn't know`);
  return 'origin' as const;
}

/** A class option, as rules data and English text. */
export function toOptionalFeature(feature: FiveToolsOptionalFeature): {
  data: OptionalFeatureData;
  text: OptionalFeatureText;
} {
  const unknown = Object.keys(feature).filter((key) => !READ.has(key) && !IGNORED.has(key));
  if (unknown.length)
    throw new Error(`${feature.name}: fields the importer doesn't know: ${unknown}`);

  const prerequisite = toPrerequisite(feature.name, feature.prerequisite);
  const spells = toSpells(feature.name, feature.additionalSpells);
  const cost = toCost(feature.name, feature.consumes);
  const skills = toSkills(feature.name, feature.skillProficiencies);
  const featChoice = toFeatChoice(feature.name, feature.featProgression);
  return {
    data: {
      id: contentIdFromName(feature.name),
      categories: feature.featureType,
      ...(prerequisite && { prerequisite }),
      ...(spells && { spells }),
      ...(cost && { cost }),
      ...(skills && { skills }),
      ...(featChoice && { featChoice }),
    },
    text: { name: feature.name, description: renderEntries(feature.entries) },
  };
}
