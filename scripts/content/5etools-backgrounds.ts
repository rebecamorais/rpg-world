import { contentIdFromName } from '@shared/content/content-key';
import type {
  BackgroundData,
  BackgroundText,
} from '@shared/systems/dnd5e/content/background.schema';

import { type Entry, renderEntries } from './5etools-spells';

/*
 * Converts 5etools backgrounds (data/backgrounds.json) to the content format: the SRD 5.1
 * background (PHB) and the SRD 5.2 backgrounds (XPHB). Only the fields the conversion reads are
 * typed; any other field stops the import, so nothing is lost without anyone noticing.
 */

type FiveToolsAbility = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';
type Flags = Record<string, boolean | number>;

export interface FiveToolsBackground {
  name: string;
  source: string;
  srd?: boolean;
  srd52?: boolean;
  ability?: { choose: { weighted: { from: FiveToolsAbility[]; weights: number[] } } }[];
  feats?: Record<string, boolean>[];
  skillProficiencies?: Flags[];
  toolProficiencies?: Flags[];
  languageProficiencies?: Flags[];
  entries: Entry[];
}

const BOOKS = {
  'srd-5.1': { source: 'PHB', flag: 'srd' },
  'srd-5.2': { source: 'XPHB', flag: 'srd52' },
} as const;

export type BackgroundBook = keyof typeof BOOKS;

/** Fields read by `toBackground`, and fields left out on purpose (their content is in the text). */
const READ = new Set([
  'name',
  'source',
  'srd',
  'srd52',
  'ability',
  'feats',
  'skillProficiencies',
  'toolProficiencies',
  'languageProficiencies',
  'entries',
]);
const IGNORED = new Set([
  'page',
  'basicRules',
  'basicRules2024',
  'reprintedAs',
  'edition',
  'hasFluff',
  'hasFluffImages',
  // The A/B equipment and the gold: in the text until the sheet uses them
  'startingEquipment',
]);

const TOOL_KINDS: Record<string, 'gaming-set'> = { anyGamingSet: 'gaming-set' };

export const isSrdBackground = (background: FiveToolsBackground, book: BackgroundBook) =>
  background.source === BOOKS[book].source && background[BOOKS[book].flag] === true;

type Ability = NonNullable<BackgroundData['abilityScores']>[number];
type Skill = BackgroundData['skills'][number];

const upper = (ability: FiveToolsAbility) => ability.toUpperCase() as Ability;
const skillKey = (skill: string) => skill.toUpperCase().replace(/ /g, '_') as Skill;

/** Only one way to pick, so a list of alternatives stops the import. */
function single<T>(name: string, what: string, entries: T[] | undefined): T | undefined {
  const [entry, ...rest] = entries ?? [];
  if (rest.length) throw new Error(`${name}: ${what} with alternatives`);
  return entry;
}

/** 2024: +2/+1 or +1/+1/+1, always among the same three abilities. */
function toAbilityScores(name: string, entries: FiveToolsBackground['ability']) {
  if (!entries?.length) return undefined;
  const lists = new Set(entries.map((entry) => entry.choose.weighted.from.join()));
  const [first] = entries;
  const weights = entries.map((entry) => entry.choose.weighted.weights.join()).sort();
  if (
    lists.size > 1 ||
    first.choose.weighted.from.length !== 3 ||
    weights.join(';') !== '1,1,1;2,1'
  )
    throw new Error(`${name}: ability scores the importer doesn't know`);
  return first.choose.weighted.from.map(upper);
}

/**
 * `magic initiate; cleric|xphb` -> the feat `magic-initiate` with the cleric spell list. The feat
 * must be from the background's own book.
 */
function toFeat(name: string, source: string, entries: FiveToolsBackground['feats']) {
  const entry = single(name, 'feat', entries);
  if (!entry) return undefined;
  const keys = Object.keys(entry);
  if (keys.length !== 1 || entry[keys[0]] !== true)
    throw new Error(`${name}: feat the importer doesn't know: ${keys}`);
  const [key, featSource = 'phb'] = keys[0].split('|');
  if (featSource.toLowerCase() !== source.toLowerCase())
    throw new Error(`${name}: feat from another book: ${keys[0]}`);
  const [feat, spellList] = key.split(';').map((part) => part.trim());
  return {
    id: contentIdFromName(feat),
    ...(spellList && { spellList: contentIdFromName(spellList) }),
  };
}

function toSkills(name: string, entries: FiveToolsBackground['skillProficiencies']) {
  const entry = single(name, 'skills', entries) ?? {};
  const skills = Object.keys(entry);
  if (!skills.length || skills.some((skill) => entry[skill] !== true))
    throw new Error(`${name}: skills the importer doesn't know`);
  return skills.map(skillKey);
}

function toTools(name: string, entries: FiveToolsBackground['toolProficiencies']) {
  const entry = single(name, 'tools', entries) ?? {};
  const tools: string[] = [];
  let toolChoice: BackgroundData['toolChoice'];
  for (const [key, value] of Object.entries(entry)) {
    if (value === true) tools.push(contentIdFromName(key));
    else if (Object.hasOwn(TOOL_KINDS, key) && typeof value === 'number' && !toolChoice)
      toolChoice = { count: value, from: [TOOL_KINDS[key]] };
    else throw new Error(`${name}: tool proficiency the importer doesn't know: ${key}`);
  }
  return toolChoice ? { tools, toolChoice } : { tools };
}

function toLanguages(name: string, entries: FiveToolsBackground['languageProficiencies']) {
  const entry = single(name, 'languages', entries);
  if (!entry) return undefined;
  const { anyStandard, ...named } = entry;
  if (Object.keys(named).length || typeof anyStandard !== 'number')
    throw new Error(`${name}: languages the importer doesn't know`);
  return { anyStandard };
}

/** A background, as rules data and English text. */
export function toBackground(background: FiveToolsBackground): {
  data: BackgroundData;
  text: BackgroundText;
} {
  const { name } = background;
  const unknown = Object.keys(background).filter((key) => !READ.has(key) && !IGNORED.has(key));
  if (unknown.length) throw new Error(`${name}: fields the importer doesn't know: ${unknown}`);

  const abilityScores = toAbilityScores(name, background.ability);
  const feat = toFeat(name, background.source, background.feats);
  const languages = toLanguages(name, background.languageProficiencies);
  return {
    data: {
      id: contentIdFromName(name),
      ...(abilityScores && { abilityScores }),
      ...(feat && { feat }),
      skills: toSkills(name, background.skillProficiencies),
      ...toTools(name, background.toolProficiencies),
      ...(languages && { languages }),
    },
    text: { name, description: renderEntries(background.entries) },
  };
}
