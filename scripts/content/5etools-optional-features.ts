import { contentIdFromName } from '@shared/content/content-key';
import { SKILL_KEYS, type SkillKey } from '@shared/systems/dnd5e/constants/skill';
import type {
  OptionalFeatureData,
  OptionalFeatureText,
} from '@shared/systems/dnd5e/content/optional-feature.schema';

import { type SrdFixes, applySrdFixes, toGm, unusedFixKeys } from './5etools-common';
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
function fixed(name: string, refs: SpellRef[], extra: Omit<GrantedSpell, 'id'> = {}) {
  if (refs.some((ref) => typeof ref !== 'string' && typeof ref.choose !== 'string'))
    throw new Error(`${name}: spells the importer doesn't know: an object that isn't a choice`);
  return refs
    .filter((ref) => typeof ref === 'string')
    .map((ref): GrantedSpell => ({ id: idFromRef(ref), ...extra }));
}

/** `{ _: … }`: the same spells at every level. A level-gated key ("5") would be lost. */
function everyLevel<T>(name: string, field: string, value: { _: T } | undefined): T | undefined {
  const unknown = Object.keys(value ?? {}).filter((key) => key !== '_');
  if (unknown.length)
    throw new Error(`${name}: spells the importer doesn't know: ${field}.${unknown}`);
  return value?._;
}

/*
 * 5etools encodes these two differently from the SRD text: Chains of Carceri (2014) is at will
 * (the long-rest limit is per creature), and Pact of the Chain (2024) is cast without a spell
 * slot, not as a ritual. Each correction checks it still finds what it fixes, so a 5etools fix
 * stops the import instead of being overwritten.
 */
const SPELL_CORRECTIONS: Record<string, { from: GrantedSpell[]; to: GrantedSpell[] }> = {
  'Chains of Carceri|PHB': {
    from: [{ id: 'hold-monster', daily: 1 }],
    to: [{ id: 'hold-monster' }],
  },
  'Pact of the Chain|XPHB': {
    from: [{ id: 'find-familiar', ritual: true }],
    to: [{ id: 'find-familiar' }],
  },
};

function corrected(feature: FiveToolsOptionalFeature, spells: GrantedSpell[] | undefined) {
  const key = `${feature.name}|${feature.source}`;
  if (!Object.hasOwn(SPELL_CORRECTIONS, key)) return spells;
  const { from, to } = SPELL_CORRECTIONS[key];
  if (JSON.stringify(spells) !== JSON.stringify(from))
    throw new Error(`${feature.name}: the spell correction no longer matches 5etools`);
  return to;
}

function toSpells(name: string, entries: AdditionalSpells[] | undefined) {
  if (!entries?.length) return undefined;
  if (entries.length > 1) throw new Error(`${name}: spells with alternatives`);
  const [entry] = entries;
  const unknown = Object.keys(entry).filter(
    (key) => !['ability', 'innate', 'known', 'prepared'].includes(key),
  );
  if (unknown.length) throw new Error(`${name}: spells the importer doesn't know: ${unknown}`);
  // A fixed spell in known/prepared would be lost: only the player's picks may be there
  if (entry.ability !== undefined && entry.ability !== 'cha')
    throw new Error(`${name}: spellcasting ability the importer doesn't know: ${entry.ability}`);
  for (const field of ['known', 'prepared'] as const) {
    const refs = everyLevel(name, field, entry[field]) ?? [];
    // A fixed spell here would be lost: only the player's picks may be there
    if (fixed(name, refs).length)
      throw new Error(`${name}: fixed ${field} spells the importer doesn't know`);
  }

  const innate = everyLevel(name, 'innate', entry.innate);
  let spells: GrantedSpell[] = [];
  if (Array.isArray(innate)) spells = fixed(name, innate);
  else if (innate) {
    const unknownInnate = Object.keys(innate).filter((key) => !['daily', 'ritual'].includes(key));
    const unknownDaily = Object.keys(innate.daily ?? {}).filter((key) => key !== '1e');
    if (unknownInnate.length || unknownDaily.length)
      throw new Error(
        `${name}: spells the importer doesn't know: ${[...unknownInnate, ...unknownDaily]}`,
      );
    spells = [
      ...fixed(name, innate.daily?.['1e'] ?? [], { daily: 1 }),
      ...fixed(name, innate.ritual ?? [], { ritual: true }),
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

/**
 * Where the 5etools text isn't the SRD's, by `<name>|<source>`; each `from` was compared with the
 * PDF, and the import stops when one is no longer in the text.
 */
const SRD_FIXES: SrdFixes = {
  // SRD 5.1 p. 44: "…aren't eligible, but ray of frost is." (Chromatic Orb isn't in the SRD)
  'Twinned Spell|PHB': [
    {
      from: '{@spell ray of frost} and {@spell chromatic orb} are.',
      to: '{@spell ray of frost} is.',
    },
  ],
  // SRD 5.1 p. 47: "…each time you create it." (chapter 5 is the Player's Handbook's)
  'Pact of the Blade|PHB': [{ from: ' (see chapter 5 for weapon options)', to: '' }],
  // SRD 5.1 p. 47: the wording before the PHB errata
  'Pact of the Chain|PHB': [
    {
      from: 'to use its reaction to make one attack of its own.',
      to: 'to make one attack of its own with its reaction.',
    },
  ],
  // SRD 5.2.1 p. 74: no Slaad Tadpole, and "(see “Monsters” for the familiar's stat block)"
  'Pact of the Chain|XPHB': [
    { from: '{@creature Slaad Tadpole|XMM}, ', to: '' },
    { from: '(see appendix B for', to: '(see “Monsters” for' },
  ],
};

/** Fix keys the import didn't see (`<name>|<source>`): 5etools renamed or dropped them. */
export const unusedSrdFixes = (seen: string[]) => unusedFixKeys(SRD_FIXES, seen);

/** A class option, as rules data and English text. */
export function toOptionalFeature(feature: FiveToolsOptionalFeature): {
  data: OptionalFeatureData;
  text: OptionalFeatureText;
} {
  const unknown = Object.keys(feature).filter((key) => !READ.has(key) && !IGNORED.has(key));
  if (unknown.length)
    throw new Error(`${feature.name}: fields the importer doesn't know: ${unknown}`);

  const prerequisite = toPrerequisite(feature.name, feature.prerequisite);
  const spells = corrected(feature, toSpells(feature.name, feature.additionalSpells));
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
    text: {
      name: feature.name,
      description: toGm(
        applySrdFixes(
          SRD_FIXES,
          `${feature.name}|${feature.source}`,
          renderEntries(feature.entries),
        ),
      ),
    },
  };
}
