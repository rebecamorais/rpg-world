import type {
  ConditionData,
  ConditionText,
  ExhaustionRules,
} from '@shared/systems/dnd5e/content/condition.schema';

import { type Entry, renderEntries } from './5etools-spells';

/*
 * Converts 5etools conditions (data/conditionsdiseases.json) to the content format.
 * Only the fields the conversion reads are typed.
 */

export interface FiveToolsCondition {
  name: string;
  source: string;
  /** The SRD 5.2 condition (on the 2024 book's). */
  srd52?: boolean;
  /** The SRD 5.1 condition (on the 2014 book's). */
  srd?: boolean;
  entries: Entry[];
}

export const toConditionId = (condition: FiveToolsCondition) =>
  condition.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/*
 * What exhaustion does, checked in the official PDFs. 5etools only has the text, so the rules are
 * written here, by the book the condition comes from.
 */
const EXHAUSTION: Record<string, ExhaustionRules> = {
  // SRD 5.1, p. 358: the "Level | Effect" table; each level adds to the lower ones.
  PHB: {
    kind: 'table',
    levels: [
      ['ability-check-disadvantage'],
      ['speed-halved'],
      ['attack-disadvantage', 'saving-throw-disadvantage'],
      ['hp-max-halved'],
      ['speed-zero'],
      ['death'],
    ],
  },
  // SRD 5.2.1, p. 181: D20 Tests reduced by 2 × level, Speed by 5 ft × level, death at 6.
  XPHB: { kind: 'per-level', d20TestPenalty: 2, speedPenaltyFt: 5, deathAt: 6 },
};

export function toConditionData(condition: FiveToolsCondition): ConditionData {
  const id = toConditionId(condition);
  if (id !== 'exhaustion') return { id };
  const exhaustion = EXHAUSTION[condition.source];
  if (!exhaustion) throw new Error(`Exhaustion from an unknown book: ${condition.source}`);
  return { id, maxLevel: 6, exhaustion };
}

export const toConditionText = (condition: FiveToolsCondition): ConditionText => ({
  name: condition.name,
  description: renderEntries(condition.entries),
});
