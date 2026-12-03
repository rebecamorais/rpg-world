import { contentIdFromName } from '@shared/content/content-key';
import type {
  ActionData,
  ActionTime,
  RuleData,
  RuleText,
  StatusData,
} from '@shared/systems/dnd5e/content/rule.schema';

import { type Entry, renderEntries } from './5etools-spells';

/*
 * Converts the 5etools rules glossary (data/variantrules.json), actions (data/actions.json) and
 * statuses (`status` in data/conditionsdiseases.json) to the content format. Only the fields the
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

const BOOKS = {
  'srd-5.1': { source: 'PHB', flag: 'srd' },
  'srd-5.2': { source: 'XPHB', flag: 'srd52' },
} as const;

export type RulesBook = keyof typeof BOOKS;

/** Fields every kind may carry and the conversion leaves out on purpose (the rest is read). */
const IGNORED = ['page', 'srd', 'srd52', 'basicRules', 'basicRules2024', 'reprintedAs'];

function checkFields(entry: object, read: string[]) {
  const known = new Set([...read, ...IGNORED]);
  const unknown = Object.keys(entry).filter((key) => !known.has(key));
  if (unknown.length) {
    const { name } = entry as { name: string };
    throw new Error(`${name}: fields the importer doesn't know: ${unknown.join(', ')}`);
  }
}

/**
 * The book's own entries that 5etools marks as SRD. Only PHB and XPHB: the SRD-marked DMG entries
 * (Activate an Item, Madness) carry the DMG's text, not the SRD's.
 */
export const isSrdRule = (entry: Common, book: RulesBook) =>
  entry.source === BOOKS[book].source && entry[BOOKS[book].flag] === true;

/**
 * 5etools asks for a number to roll in the Carrying Capacity table
 * (`{@dice #$prompt_number:…$# × 7.5|Str. × 7.5}`); the SRD prints the display text.
 */
const unprompt = (text: string) => text.replace(/\{@dice #\$prompt_number[^|}]*\|([^}]*)\}/g, '$1');

const render = (entries: Entry[]) => unprompt(renderEntries(entries));

/**
 * Sentences of the 5etools 2014 text that come from the PHB errata and aren't in the SRD 5.1
 * (checked against its PDF). If 5etools stops having one, the import stops.
 */
const SRD_51_REMOVALS: Readonly<Record<string, string>> = {
  Grapple: ' You succeed automatically if the target is {@condition incapacitated}.',
  Shove: ' You succeed automatically if the target is {@condition incapacitated}.',
};

function withoutErrata(name: string, description: string) {
  const sentence = SRD_51_REMOVALS[name];
  if (!sentence) return description;
  if (!description.includes(sentence))
    throw new Error(`${name}: the PHB errata sentence to remove is no longer in the 5etools text`);
  return description.replace(sentence, '');
}

const text = (entry: Common, description = render(entry.entries)): RuleText => ({
  name: entry.name,
  description,
});

export function toRule(rule: FiveToolsRule): { data: RuleData; text: RuleText } {
  checkFields(rule, ['name', 'source', 'ruleType', 'entries']);
  return { data: { id: contentIdFromName(rule.name) }, text: text(rule) };
}

export function toStatus(status: FiveToolsStatus): { data: StatusData; text: RuleText } {
  checkFields(status, ['name', 'source', 'entries']);
  return { data: { id: contentIdFromName(status.name) }, text: text(status) };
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

/** "two-weapon fighting|xphb" → `two-weapon-fighting`, only when it is the same book's action. */
function toSeeAlso(refs: string[] | undefined, book: RulesBook) {
  const ids = (refs ?? [])
    .map((ref) => ref.split('|'))
    .filter(([, source = 'phb']) => source.toUpperCase() === BOOKS[book].source)
    .map(([name]) => contentIdFromName(name));
  return ids.length ? { seeAlso: ids } : {};
}

export function toAction(
  action: FiveToolsAction,
  book: RulesBook,
): { data: ActionData; text: RuleText } {
  checkFields(action, ['name', 'source', 'time', 'seeAlsoAction', 'entries']);
  const description = render(action.entries);
  return {
    data: {
      id: contentIdFromName(action.name),
      time: toTime(action.name, action.time),
      ...toSeeAlso(action.seeAlsoAction, book),
    },
    text: text(action, book === 'srd-5.1' ? withoutErrata(action.name, description) : description),
  };
}
