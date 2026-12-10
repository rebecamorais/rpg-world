import { type Formula, principalDie } from '@shared/dice/parse';
import type { RollMode, RollResult } from '@shared/dice/roll';

import type { DieKind } from './polyhedra';

/** One solid on the table, and what it must show. */
export interface TableDie {
  kind: DieKind;
  value: number;
  /** False for the d20 that advantage or disadvantage drops. */
  kept: boolean;
}

/** More than this many solids is noise on a phone, and slow: the flat dice take over. */
export const MAX_TABLE_DICE = 12;

const SINGLE: Partial<Record<number, DieKind>> = {
  4: 'D4',
  6: 'D6',
  8: 'D8',
  10: 'D10',
  12: 'D12',
  20: 'D20',
};

/** The solids of one die of the engine. A d100's 100 is "00" and "0". Null without a solid (d2, d3). */
function solids(faces: number, value: number, kept: boolean): TableDie[] | null {
  if (faces === 100) {
    return [
      { kind: 'tens', value: (Math.floor(value / 10) % 10) * 10, kept },
      { kind: 'units', value: value % 10, kept },
    ];
  }
  const kind = SINGLE[faces];
  return kind ? [{ kind, value, kept }] : null;
}

/**
 * The solids that show a roll the engine already decided. Null when this roll is better flat: too
 * many dice, or a die with no solid. This only reads the result; it never makes a number.
 */
export function tableDice(result: Pick<RollResult, 'parts'>): TableDie[] | null {
  const dice: TableDie[] = [];
  for (const part of result.parts) {
    if (part.kind !== 'dice') continue;
    for (const [index, value] of part.rolls.entries()) {
      const own = solids(part.faces, value, !part.principal || part.principal.kept === index);
      if (!own) return null;
      dice.push(...own);
      if (dice.length > MAX_TABLE_DICE) return null;
    }
  }
  return dice.length > 0 ? dice : null;
}

/** The solids a roll will need, known before its answer: they can be in the air while it waits. */
export function plannedKinds(formula: Formula, mode: RollMode): DieKind[] | null {
  const principal = principalDie(formula);
  const kinds: DieKind[] = [];
  for (const [index, term] of formula.terms.entries()) {
    if (term.kind !== 'dice') continue;
    const twice = mode === 'critical' || (index === principal && mode !== 'normal');
    const count = term.count * (twice ? 2 : 1);
    const own = solids(term.faces, 1, true);
    if (!own || kinds.length + own.length * count > MAX_TABLE_DICE) return null;
    for (let i = 0; i < count; i += 1) kinds.push(...own.map((die) => die.kind));
  }
  return kinds.length > 0 ? kinds : null;
}
