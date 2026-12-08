import { contentIdFromName } from '@shared/content/content-key';
import type {
  ActionData,
  ActionTime,
  RuleData,
  RuleText,
  SenseData,
  StatusData,
} from '@shared/systems/dnd5e/content/rule.schema';

import {
  type SrdFixes,
  applySrdFixes,
  checkFields as checkFieldsOf,
  renderSrd,
  toGm,
  unusedFixKeys,
} from './5etools-common';
import type { Entry } from './5etools-spells';

/*
 * Converts the 5etools rules glossary (data/variantrules.json), actions (data/actions.json),
 * statuses (`status` in data/conditionsdiseases.json) and senses (data/senses.json) to the content
 * format. Only the fields the
 * conversion reads are typed; any other field stops the import, so nothing is lost without anyone
 * noticing.
 */

interface Common {
  name: string;
  source: string;
  page?: number;
  srd?: boolean;
  srd52?: boolean;
  basicRules?: boolean;
  basicRules2024?: boolean;
  reprintedAs?: string[];
  entries: Entry[];
}

export interface FiveToolsRule extends Common {
  /** `C`: a core rule (every SRD 5.2 entry). */
  ruleType?: string;
}

export interface FiveToolsAction extends Common {
  time: ({ number: number; unit: string } | string)[];
  seeAlsoAction?: string[];
}

export type FiveToolsStatus = Common;

export type FiveToolsSense = Common;

const BOOKS = {
  'srd-5.1': { source: 'PHB', flag: 'srd' },
  'srd-5.2': { source: 'XPHB', flag: 'srd52' },
} as const;

export type RulesBook = keyof typeof BOOKS;

/** Fields every kind may carry and the conversion leaves out on purpose (the rest is read). */
const IGNORED = ['page', 'srd', 'srd52', 'basicRules', 'basicRules2024', 'reprintedAs'];

const checkFields = (entry: object, read: string[]) => checkFieldsOf(entry, read, IGNORED);

/**
 * The book's own entries that 5etools marks as SRD. Only PHB and XPHB: the SRD-marked DMG entries
 * (Activate an Item, Madness) carry the DMG's text, not the SRD's.
 */
export const isSrdRule = (entry: Common, book: RulesBook) =>
  entry.source === BOOKS[book].source && entry[BOOKS[book].flag] === true;

/**
 * The senses the SRD prints. 5.1 has Tremorsense only in its monster rules (p. 257), which 5etools
 * keeps in the Monster Manual's entry; the other three come from the PHB (p. 86 of the SRD).
 */
const SENSE_SOURCES: Readonly<Record<RulesBook, readonly string[]>> = {
  'srd-5.1': ['PHB', 'MM'],
  'srd-5.2': ['XPHB'],
};

export const isSrdSense = (entry: Common, book: RulesBook) =>
  SENSE_SOURCES[book].includes(entry.source) && entry[BOOKS[book].flag] === true;

type Kind = 'rule' | 'action' | 'status' | 'sense';

/**
 * Where the 5etools text (PHB/XPHB, with the PHB errata) isn't the SRD's: sentences from the paid
 * books or the errata, references to the paid books and their chapters, and typos. Each `from` was
 * found by comparing every sentence with the SRD 5.1 and 5.2.1 PDFs (decision 6 of the plan
 * 2026-12-03-glossario-de-regras-em-arquivo). If 5etools stops having one, the import stops.
 */
const SRD_FIXES: Readonly<Record<RulesBook, SrdFixes>> = {
  'srd-5.1': {
    'action:Cast a Spell': [
      {
        from: ' See {@book chapter 10|phb|10|casting a spell} for the rules on spellcasting.',
        to: '',
      },
    ],
    'action:Dodge': [
      { from: '(as explained in the appendix)', to: '(as explained in appendix PH-A)' },
    ],
    'action:Don or Doff a Shield': [
      {
        from: ' A {@item shield|phb} can be donned or doffed as an action.',
        to: '\nDonning and Doffing Armor\nCategory | Don | Doff\nShield | 1 action | 1 action',
      },
    ],
    'action:Grapple': [
      // PHB errata
      { from: ' You succeed automatically if the target is {@condition incapacitated}.', to: '' },
      { from: ', and it must be within your reach.', to: ' and must be within your reach.' },
      {
        from: 'by making a grapple check, a Strength',
        to: 'by making a grapple check instead of an attack roll: a Strength',
      },
      { from: '(see the appendix)', to: '(see appendix PH-A)' },
      { from: 'Moving a Grappled Target.', to: 'Moving a Grappled Creature.' },
    ],
    'action:Hide': [
      { from: ' in {@book chapter 7|phb|7|hiding} for hiding', to: ' for hiding' },
      { from: '" section in the Player\'s Handbook.', to: '" section.' },
    ],
    'action:Opportunity Attack': [
      {
        from: 'everyone is constantly watching for enemies to drop their guard. You can rarely move heedlessly past your foes without putting yourself in danger; doing so provokes an opportunity attack.',
        to: 'everyone is constantly watching for a chance to strike an enemy who is fleeing or passing by. Such a strike is called an opportunity attack.',
      },
      {
        from: "The attack interrupts the provoking creature's movement, occurring right before",
        to: 'The attack occurs right before',
      },
    ],
    'action:Ready': [
      { from: ' (explained in {@book chapter 10|phb|10|concentration})', to: '' },
      // PHB errata
      { from: '\nYou have until the start of your next turn to use a readied action.', to: '' },
    ],
    'action:Shove': [
      // PHB errata
      { from: ' You succeed automatically if the target is {@condition incapacitated}.', to: '' },
      {
        from: 'The target of your shove must be no more than one size larger than you, and it must be within your reach. You make',
        to: 'The target must be no more than one size larger than you and must be within your reach. Instead of making an attack roll, you make',
      },
      { from: 'If you succeed, you either knock', to: 'If you win the contest, you either knock' },
    ],
    // p. 86 prints the 2014 wording, before the PHB errata 5etools has
    'sense:Darkvision': [
      {
        from: 'can see in dim light as if it were bright light and in darkness as if it were dim light',
        to: 'can see in darkness as if the darkness were dim light',
      },
      { from: 'discern color in that darkness', to: 'discern color in darkness' },
    ],
    // p. 257, in the monster rules: "A monster…" where the Monster Manual says "A creature…"
    'sense:Tremorsense': [
      { from: 'A creature with tremorsense', to: 'A monster with tremorsense' },
      {
        from: 'provided that the creature and the source',
        to: 'provided that the monster and the source',
      },
    ],
  },
  'srd-5.2': {
    'action:Don or Doff a Shield': [
      {
        from: 'A {@item Shield|XPHB} can be donned or doffed as an action.',
        to: '{@item Shield|XPHB} (Utilize Action to Don or Doff).',
      },
    ],
    'action:End Concentration': [
      { from: 'You can end Concentration', to: 'The creator can end Concentration' },
    ],
    'action:Hide': [{ from: 'you try to conceal yourself', to: 'you try to hide yourself' }],
    'rule:Carrying Capacity': [
      { from: 'Strength score determines', to: 'Strength score determine' },
    ],
    'rule:Challenge Rating': [
      {
        from: "The {@book Dungeon Master's Guide|XDMG} provides guidance to the DM",
        // The SRD's own chapter and section names, as it cites them
        to: '"Gameplay Toolbox" ("Combat Encounters") provides guidance to the GM',
      },
    ],
    'rule:Experience Points': [
      {
        from: '(XP) which are awarded by the Dungeon Master.',
        to: '(XP), which are awarded by the Game Master.',
      },
      {
        from: " The {@book Dungeon Master's Guide|XDMG} provides guidance on awarding XP.",
        to: '',
      },
    ],
    'rule:Hit Point Dice': [
      {
        from: 'as explained in {@book chapter 2|XPHB|2}.',
        to: 'as explained in "Character Creation."',
      },
    ],
    'rule:Initiative': [
      {
        from: 'The combat rules in {@book chapter 1|XPHB|1}',
        to: 'The combat rules in "Playing the Game"',
      },
    ],
    'rule:Spell': [
      { from: 'described in {@book chapter 7|XPHB|7}.', to: 'described in "Spells."' },
    ],
    'rule:Stat Block': [
      { from: 'Med ium', to: 'Medium' },
      // Twice: AC, Initiative, and HP; Ability Scores
      { from: 'detailed in {@book chapter 1|XPHB|1}.', to: 'detailed in "Playing the Game."' },
      { from: 'is detailed in the {@book Monster Manual|XMM}.', to: 'is detailed in "Monsters."' },
    ],
    'rule:Unarmed Strike': [{ from: 'head-butt', to: 'headbutt' }],
  },
};

const srdText = (kind: Kind, book: RulesBook, name: string, description: string) =>
  toGm(applySrdFixes(SRD_FIXES[book], `${kind}:${name}`, description));

/** Entries the fix table names that the import didn't see: 5etools renamed or dropped them. */
export const unusedSrdFixes = (book: RulesBook, seen: { kind: Kind; name: string }[]) =>
  unusedFixKeys(
    SRD_FIXES[book],
    seen.map(({ kind, name }) => `${kind}:${name}`),
  );

const text = (kind: Kind, entry: Common, book: RulesBook): RuleText => ({
  name: entry.name,
  description: srdText(kind, book, entry.name, renderSrd(entry.entries)),
});

export function toRule(rule: FiveToolsRule, book: RulesBook): { data: RuleData; text: RuleText } {
  checkFields(rule, ['name', 'source', 'ruleType', 'entries']);
  return { data: { id: contentIdFromName(rule.name) }, text: text('rule', rule, book) };
}

export function toStatus(
  status: FiveToolsStatus,
  book: RulesBook,
): { data: StatusData; text: RuleText } {
  checkFields(status, ['name', 'source', 'entries']);
  return { data: { id: contentIdFromName(status.name) }, text: text('status', status, book) };
}

const UNITS: Readonly<Record<string, ActionTime>> = {
  action: 'action',
  bonus: 'bonus',
  reaction: 'reaction',
};
const WORDS: Readonly<Record<string, ActionTime>> = { Free: 'free', Varies: 'varies' };

function toTime(name: string, time: FiveToolsAction['time']): ActionTime {
  const [only, ...rest] = time;
  const value =
    typeof only === 'string'
      ? WORDS[only]
      : only?.number === 1 && Object.hasOwn(UNITS, only.unit)
        ? UNITS[only.unit]
        : undefined;
  if (!value || rest.length) throw new Error(`${name}: time the importer doesn't know`);
  return value;
}

/** Books whose actions the SRD leaves out (Disarm, Mark, Shove Aside, from the DMG 2014 optional rules). */
const OTHER_BOOKS = new Set(['DMG']);

/**
 * "two-weapon fighting|xphb" → `two-weapon-fighting`, only when it is the same book's action. A ref
 * to a book other than the DMG stops the import, so a new one isn't dropped without anyone noticing.
 */
function toSeeAlso(name: string, refs: string[] | undefined, book: RulesBook) {
  const ids = (refs ?? [])
    .map((ref) => ref.split('|'))
    .filter(([ref, source = 'phb']) => {
      const upper = source.toUpperCase();
      if (upper === BOOKS[book].source) return true;
      if (OTHER_BOOKS.has(upper)) return false;
      throw new Error(`${name}: see also from a book the importer doesn't know: ${ref}|${source}`);
    })
    .map(([ref]) => contentIdFromName(ref));
  return ids.length ? { seeAlso: ids } : {};
}

export function toAction(
  action: FiveToolsAction,
  book: RulesBook,
): { data: ActionData; text: RuleText } {
  checkFields(action, ['name', 'source', 'time', 'seeAlsoAction', 'entries']);
  return {
    data: {
      id: contentIdFromName(action.name),
      time: toTime(action.name, action.time),
      ...toSeeAlso(action.name, action.seeAlsoAction, book),
    },
    text: text('action', action, book),
  };
}

export function toSense(
  sense: FiveToolsSense,
  book: RulesBook,
): { data: SenseData; text: RuleText } {
  checkFields(sense, ['name', 'source', 'entries']);
  return { data: { id: contentIdFromName(sense.name) }, text: text('sense', sense, book) };
}
