import { contentIdFromName } from '@shared/content/content-key';
import type {
  HazardData,
  HazardText,
  TrapData,
  TrapText,
} from '@shared/systems/dnd5e/content/trap.schema';

import {
  type SrdFixes,
  applySrdFixes,
  checkFields,
  renderSrd,
  unusedFixKeys,
} from './5etools-common';
import type { Entry } from './5etools-spells';

/*
 * Converts the 5etools traps and hazards (data/trapshazards.json) to the content format. Only the
 * fields the conversion reads are typed; any other field stops the import.
 */

interface Common {
  name: string;
  source: string;
  page?: number;
  srd?: boolean;
  srd52?: boolean;
  reprintedAs?: string[];
  hasFluffImages?: boolean;
  /** `MECH`, `MAG` (2014 traps), `TRP` (2024 traps), `ENV` (2024 environmental hazards). */
  trapHazType?: string;
  entries: Entry[];
}

export interface FiveToolsTrap extends Common {
  rating?: { tier: number; threat: string }[];
  trigger?: string[];
  duration?: { type: string; condition?: string }[];
}

export type FiveToolsHazard = Common;

/**
 * The SRD's traps are the GM book's (DMG, XDMG). Its hazards are the XDMG "Environmental Effects"
 * and the glossary's hazards, which 5etools files under the XPHB. The SRD 5.1 has no hazards: its
 * Falling, Suffocating and Food and Water are rules of "The Environment".
 */
const BOOKS = {
  'srd-5.1': { sources: ['DMG'], flag: 'srd' },
  'srd-5.2': { sources: ['XDMG', 'XPHB'], flag: 'srd52' },
} as const;

export type TrapBook = keyof typeof BOOKS;

const IGNORED = ['page', 'srd', 'srd52', 'reprintedAs', 'hasFluffImages'];

export const isSrdEntry = (entry: Common, book: TrapBook) =>
  (BOOKS[book].sources as readonly string[]).includes(entry.source) &&
  entry[BOOKS[book].flag] === true;

/**
 * Where the 5etools text isn't the SRD's, found by comparing every sentence with the SRD 5.1 and
 * 5.2.1 PDFs. A reference to a paid book becomes the SRD's wording (decision 5 of the plan
 * 2026-12-08-armadilhas-perigos-doencas-em-arquivo).
 */
const SRD_FIXES: Readonly<Record<TrapBook, SrdFixes>> = {
  'srd-5.1': {
    'trap:Pits': [
      {
        // SRD 5.1, p. 197: "The cover can also be smashed open."
        from: " open (determine the cover's statistics using the guidelines in chapter 8).",
        to: ' open.',
      },
    ],
    'trap:Sphere of Annihilation': [
      // SRD 5.1, p. 198
      {
        from: '{@item sphere of annihilation}, as described in chapter 7, "Treasure."',
        to: '{@item sphere of annihilation}.',
      },
    ],
  },
  'srd-5.2': {
    'trap:Falling Net': [
      {
        // SRD 5.2.1, p. 199: (see "Adventuring Gear" for the Net's statistics)
        from: "(see the {@book Player's Handbook|XPHB} for the",
        to: '(see "Adventuring Gear" for the',
      },
    ],
    'trap:Hidden Pit': [
      {
        // SRD 5.2.1, p. 200: the sentence has no parentheses
        from: '(You can make the pit easier to escape by adding cracks in the walls big enough to serve as handholds and footholds.)',
        to: 'You can make the pit easier to escape by adding cracks in the walls big enough to serve as handholds and footholds.',
      },
    ],
    'trap:Poisoned Darts': [
      // SRD 5.2.1, p. 200
      { from: 'dust and cobwebs, or skillfully', to: 'dust and cobwebs or skillfully' },
    ],
    'hazard:High Altitude': [
      {
        // SRD 5.2.1, p. 195: (see "Travel Pace")
        from: '(see "{@book Travel Pace|XDMG|1|Travel Pace}" in {@book chapter 2|XDMG|1}).',
        to: '(see "Travel Pace").',
      },
    ],
    'hazard:Thin Ice': [
      {
        // SRD 5.2.1, p. 195
        from: 'Below the ice is {@hazard frigid water|XDMG}.',
        to: 'Below the ice is {@hazard frigid water|XDMG} (see "Frigid Water" above).',
      },
    ],
  },
};

export const unusedSrdFixes = (book: TrapBook, seen: string[]) =>
  unusedFixKeys(SRD_FIXES[book], seen);

const describe = (book: TrapBook, key: string, entry: Common) =>
  applySrdFixes(SRD_FIXES[book], key, renderSrd(entry.entries));

const KINDS: Readonly<Record<string, 'mechanical' | 'magical'>> = {
  MECH: 'mechanical',
  MAG: 'magical',
};
const THREATS = new Set(['nuisance', 'deadly']);

function only<T>(name: string, field: string, values: T[] | undefined): T {
  if (values?.length !== 1) throw new Error(`${name}: ${field} the importer doesn't know`);
  return values[0];
}

/**
 * The duration line the SRD 5.2.1 prints where 5etools keeps only `instant`: these two traps reset
 * (p. 199-200). If 5etools changes their duration, the import stops.
 */
const PRINTED_DURATIONS: Readonly<Record<string, string>> = {
  'Fire-Casting Statue': 'Instantaneous, and the trap resets at the start of the next turn',
  'Poisoned Darts':
    'Instantaneous, and the trap resets at the start of the next turn if it has activated fewer than three times',
};

function trapData(trap: FiveToolsTrap): { data: TrapData; duration?: string } {
  const id = contentIdFromName(trap.name);
  if (trap.trapHazType !== 'TRP') {
    const kind = KINDS[trap.trapHazType ?? ''];
    if (!kind || trap.rating || trap.duration)
      throw new Error(`${trap.name}: a 2014 trap the importer doesn't know`);
    return { data: { id, kind } };
  }
  const rating = (trap.rating ?? []).map(({ tier, threat }) => {
    if (!THREATS.has(threat)) throw new Error(`${trap.name}: threat ${threat}`);
    return { tier, threat: threat as 'nuisance' | 'deadly' };
  });
  const duration = only(trap.name, 'duration', trap.duration);
  if (duration.type === 'instant' && !duration.condition)
    return {
      data: { id, rating, duration: 'instant' },
      duration: PRINTED_DURATIONS[trap.name] ?? 'Instantaneous',
    };
  if (duration.type === 'special' && duration.condition)
    return { data: { id, rating, duration: 'special' }, duration: duration.condition };
  throw new Error(`${trap.name}: duration the importer doesn't know`);
}

export function toTrap(trap: FiveToolsTrap, book: TrapBook): { data: TrapData; text: TrapText } {
  checkFields(
    trap,
    ['name', 'source', 'trapHazType', 'rating', 'trigger', 'duration', 'entries'],
    IGNORED,
  );
  const { data, duration } = trapData(trap);
  return {
    data,
    text: {
      name: trap.name,
      ...(trap.trigger ? { trigger: only(trap.name, 'trigger', trap.trigger) } : {}),
      ...(duration ? { duration } : {}),
      description: describe(book, `trap:${trap.name}`, trap),
    },
  };
}

export function toHazard(
  hazard: FiveToolsHazard,
  book: TrapBook,
): { data: HazardData; text: HazardText } {
  checkFields(hazard, ['name', 'source', 'trapHazType', 'entries'], IGNORED);
  if (hazard.trapHazType && hazard.trapHazType !== 'ENV')
    throw new Error(`${hazard.name}: hazard type ${hazard.trapHazType}`);
  return {
    data: {
      id: contentIdFromName(hazard.name),
      ...(hazard.trapHazType === 'ENV' ? { environmental: true as const } : {}),
    },
    text: { name: hazard.name, description: describe(book, `hazard:${hazard.name}`, hazard) },
  };
}
