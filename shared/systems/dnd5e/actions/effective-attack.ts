import { DiceError } from '@shared/dice/errors';
import { format, parse } from '@shared/dice/parse';

import { attackAbility } from '../dice/attack-rules';
import { ROLL_TAGS } from '../dice/tags';
import type { AttributeKey } from '../types';
import type { GeneratedAction } from './generated-actions';
import type { SavedAction } from './saved-actions';

/*
 * The written formula wins (rolls design, section 6, F13). A saved action rolls its formula as it
 * is: its `ability`, if any, never changes the sum. Only a generated finesse action (`auto`) picks
 * STR or DEX when it is rolled, inside its own text.
 */

/** The formula with its STR or DEX tags swapped for `ability`; a formula the engine refuses stays. */
export function withAttackAbility(formula: string, ability: 'STR' | 'DEX'): string {
  try {
    const parsed = parse(formula, { tags: ROLL_TAGS });
    return format({
      terms: parsed.terms.map((term) =>
        term.kind === 'tag' && (term.tag === 'STR' || term.tag === 'DEX')
          ? { ...term, tag: ability }
          : term,
      ),
    });
  } catch (error) {
    if (error instanceof DiceError) return formula;
    throw error;
  }
}

/** The attack formula an action rolls with these attributes. */
export function resolveAttackFormula(
  action: GeneratedAction | SavedAction,
  attributes: Record<AttributeKey, number>,
): string | null {
  if (!action.attack) return null;
  if ('form' in action && action.attack.ability === 'auto') {
    const higher = attackAbility({ properties: ['F'], form: action.form, attributes });
    return withAttackAbility(action.attack.formula, higher);
  }
  return action.attack.formula;
}
