import { contentIdFromName } from '@shared/content/content-key';
import type { SpeciesData, SpeciesText } from '@shared/systems/dnd5e/content/species.schema';

import { renderSrd } from './5etools-common';
import type { Entry } from './5etools-spells';

/*
 * Converts 5etools races (data/races.json) to the content format: the SRD 5.1 races (PHB) and
 * the SRD 5.2 species (XPHB). Only the fields the conversion reads are typed.
 */

type FiveToolsAbility = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';
type AbilityEntry = Partial<Record<FiveToolsAbility, number>> & {
  choose?: { from: FiveToolsAbility[]; count: number; amount?: number };
};
type LanguageEntry = Record<string, boolean | number>;

export interface FiveToolsRace {
  name: string;
  source: string;
  srd?: boolean;
  srd52?: boolean;
  size: string[];
  speed: number | { walk: number };
  darkvision?: number;
  ability?: AbilityEntry[];
  languageProficiencies?: LanguageEntry[];
  entries: Entry[];
}

/**
 * A subrace, named without its race ("Hill" for the Hill Dwarf); the one with no name is the race's
 * own variant and adds to it (Human's +1s).
 */
export interface FiveToolsSubrace {
  name?: string;
  raceName: string;
  raceSource: string;
  source: string;
  srd?: boolean;
  srd52?: boolean;
  ability?: AbilityEntry[];
  languageProficiencies?: LanguageEntry[];
  entries?: Entry[];
}

const BOOKS = {
  'srd-5.1': { source: 'PHB', flag: 'srd' },
  'srd-5.2': { source: 'XPHB', flag: 'srd52' },
} as const;

export type SpeciesBook = keyof typeof BOOKS;

const SIZES: Record<string, SpeciesData['size'][number]> = {
  T: 'tiny',
  S: 'small',
  M: 'medium',
  L: 'large',
  H: 'huge',
  G: 'gargantuan',
};

const isSrd = (item: { srd?: boolean; srd52?: boolean }, book: SpeciesBook) =>
  item[BOOKS[book].flag] === true;

export const isSrdSpecies = (race: FiveToolsRace, book: SpeciesBook) =>
  race.source === BOOKS[book].source && isSrd(race, book);

const known = <T>(map: Record<string, T>, key: string, what: string): T => {
  if (!Object.hasOwn(map, key)) throw new Error(`Unknown ${what} "${key}"`);
  return map[key];
};

type AbilityBonuses = NonNullable<SpeciesData['abilityBonuses']>;
type Languages = NonNullable<SpeciesData['languages']>;

const upper = (ability: FiveToolsAbility) => ability.toUpperCase() as keyof AbilityBonuses['fixed'];

function toAbilityBonuses(entries: AbilityEntry[]): AbilityBonuses | undefined {
  const [entry, ...rest] = entries;
  if (!entry) return undefined;
  if (rest.length) throw new Error('A race with alternative ability increases is not supported');
  const { choose, ...fixed } = entry;
  return {
    fixed: Object.fromEntries(
      Object.entries(fixed).map(([ability, value]) => [upper(ability as FiveToolsAbility), value]),
    ),
    ...(choose && {
      choose: { count: choose.count, amount: choose.amount ?? 1, from: choose.from.map(upper) },
    }),
  };
}

function toLanguages(entries: LanguageEntry[] | undefined): Languages | undefined {
  const [entry, ...rest] = entries ?? [];
  if (!entry) return undefined;
  if (rest.length) throw new Error('A race with alternative languages is not supported');
  const { anyStandard, ...named } = entry;
  const other = Object.keys(named).filter((language) => named[language] !== true);
  if (other.length || (anyStandard !== undefined && typeof anyStandard !== 'number'))
    throw new Error(`Unsupported language entry: ${JSON.stringify(entry)}`);
  return {
    fixed: Object.keys(named),
    ...(typeof anyStandard === 'number' && { anyStandard }),
  };
}

/** Each named top-level entry is a trait: its id, and its text without the name in front. */
function toTraits(owner: string, entries: Entry[]) {
  const traits = entries.map((entry) => {
    if (typeof entry === 'string' || !entry.name) throw new Error(`${owner}: a trait has no name`);
    return {
      id: contentIdFromName(entry.name),
      name: entry.name,
      // Without 5etools' editorial notes (Elf Trance, 2014: not on p. 4 of the SRD 5.1)
      description: renderSrd((entry.entries as Entry[] | undefined) ?? []),
    };
  });
  const ids = traits.map((trait) => trait.id);
  const repeated = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (repeated.length) throw new Error(`${owner}: repeated traits ${repeated}`);
  return {
    ids,
    texts: Object.fromEntries(
      traits.map(({ id, name, description }) => [id, { name, description }]),
    ),
  };
}

/** The race's own increases, or its unnamed variant's; 5etools never sets both, so neither do we. */
function eitherBonuses(race: AbilityBonuses | undefined, variant: AbilityBonuses | undefined) {
  if (race && variant) throw new Error('Both a race and its variant set ability increases');
  return race ?? variant;
}

/** A race or species and its SRD subraces, as rules data and English texts. */
export function toSpecies(
  race: FiveToolsRace,
  allSubraces: FiveToolsSubrace[],
  book: SpeciesBook,
): { data: SpeciesData; text: SpeciesText } {
  const subraces = allSubraces.filter(
    (sub) => sub.raceName === race.name && sub.raceSource === race.source && isSrd(sub, book),
  );
  const variant = subraces.find((sub) => !sub.name);
  const named = subraces.filter((sub) => sub.name);

  const traits = toTraits(race.name, race.entries);
  const abilityBonuses = eitherBonuses(
    toAbilityBonuses(race.ability ?? []),
    toAbilityBonuses(variant?.ability ?? []),
  );
  const languages = toLanguages(race.languageProficiencies);
  const subraceParts = named.map((sub) => {
    const name = `${sub.name} ${race.name}`;
    const subTraits = toTraits(name, sub.entries ?? []);
    const subBonuses = toAbilityBonuses(sub.ability ?? []);
    // A subrace's languages replace the race's (5etools: `overwrite.languageProficiencies`)
    const subLanguages = toLanguages(sub.languageProficiencies);
    return {
      data: {
        id: contentIdFromName(name),
        ...(subBonuses && { abilityBonuses: subBonuses }),
        ...(subLanguages && { languages: subLanguages }),
        traits: subTraits.ids,
      },
      text: { name, traits: subTraits.texts },
    };
  });

  return {
    data: {
      id: contentIdFromName(race.name),
      size: race.size.map((size) => known(SIZES, size, 'size')),
      speed: typeof race.speed === 'number' ? race.speed : race.speed.walk,
      ...(race.darkvision && { darkvision: race.darkvision }),
      ...(abilityBonuses && { abilityBonuses }),
      ...(languages && { languages }),
      traits: traits.ids,
      ...(subraceParts.length && { subraces: subraceParts.map((part) => part.data) }),
    },
    text: {
      name: race.name,
      traits: traits.texts,
      ...(subraceParts.length && {
        subraces: Object.fromEntries(subraceParts.map((part) => [part.data.id, part.text])),
      }),
    },
  };
}
