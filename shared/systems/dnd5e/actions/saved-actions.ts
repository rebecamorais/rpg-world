import { z } from 'zod';

import { ITEM_KEY } from '@shared/content/content-key';
import { DiceError, type DiceErrorCode } from '@shared/dice/errors';
import { DICE_LIMITS, checkDiceLimits, principalDie } from '@shared/dice/parse';

import { DAMAGE_TYPES } from '../content/creature.schema';
import { readSavedFormula } from '../dice/formula';
import { GENERATED_ACTION_ID } from './action-ids';
import type { ActionAttack, ActionDamage } from './generated-actions';

/*
 * The actions a person saves on the sheet (`system_data.actions`, rolls design, section 6): their
 * shape, checked by the API, and their formulas, checked by the dice engine when the sheet is
 * saved. A formula the engine would refuse to roll is never saved.
 */

export interface SavedAction {
  id: string;
  name: string;
  /** The item's key, when the action is tied to one. */
  itemRef?: string;
  /** The id of a generated action this one takes the place of. */
  replaces?: string;
  /** An Unarmed Strike: it takes the class's critical range like a weapon (section 4, F18). */
  unarmed?: true;
  attack?: ActionAttack;
  damage?: ActionDamage[];
}

const MAX_SAVED_ACTIONS = 50;
export const MAX_ACTION_NAME = 60;
export const MAX_DAMAGE_LINES = 4;
const MAX_HIDDEN_ACTIONS = 200;

const formula = z.string().min(1).max(DICE_LIMITS.maxLength);
const generatedId = z.string().max(200).regex(GENERATED_ACTION_ID);

const savedActionSchema = z
  .object({
    id: z.uuid(),
    name: z.string().trim().min(1).max(MAX_ACTION_NAME),
    itemRef: z.string().max(200).regex(ITEM_KEY).optional(),
    replaces: generatedId.optional(),
    unarmed: z.literal(true).optional(),
    attack: z
      .object({
        v: z.literal(1),
        formula,
        // Kept as the design has it; the written formula always wins (F13)
        ability: z.enum(['auto', 'STR', 'DEX']).optional(),
      })
      .optional(),
    damage: z
      .array(
        z.object({
          v: z.literal(1),
          formula,
          type: z.enum(DAMAGE_TYPES),
          versatile: z.boolean().optional(),
        }),
      )
      .min(1)
      .max(MAX_DAMAGE_LINES)
      .optional(),
  })
  .refine((action) => action.attack !== undefined || action.damage !== undefined);

/** The whole list, as the sheet has it: unique ids, at most 50. */
export const savedActionsSchema = z
  .array(savedActionSchema)
  .max(MAX_SAVED_ACTIONS)
  .refine((actions) => new Set(actions.map((a) => a.id)).size === actions.length);

/** Generated actions the person hid (`gen:` ids). */
export const hiddenActionsSchema = z.array(generatedId).max(MAX_HIDDEN_ACTIONS);

/** Why a saved action was refused: which one, which field (and damage line), the engine's code. */
export interface ActionProblem {
  index: number;
  field: 'attack' | 'damage';
  line?: number;
  code: DiceErrorCode;
}

const codeOf = (error: unknown): DiceErrorCode => {
  if (error instanceof DiceError) return error.code;
  throw error;
};

/**
 * Whether the dice engine would roll each formula: the attack needs exactly one principal d20 and
 * is checked also as it becomes with advantage (a second d20); a damage line is checked also as it
 * becomes on a critical (every die doubled). The first
 * problem, or null.
 */
export function attackProblem(attack: Pick<ActionAttack, 'v' | 'formula'>): DiceErrorCode | null {
  try {
    const parsed = readSavedFormula(attack);
    if (principalDie(parsed) === null) return 'principal-die-required';
    // As rolled with advantage or disadvantage: one more d20
    checkDiceLimits(parsed.terms, 'advantage', 1);
    return null;
  } catch (error) {
    return codeOf(error);
  }
}

export function damageProblem(damage: Pick<ActionDamage, 'v' | 'formula'>): DiceErrorCode | null {
  try {
    checkDiceLimits(readSavedFormula(damage).terms, 'critical', 0, 2);
    return null;
  } catch (error) {
    return codeOf(error);
  }
}

export function validateSavedActions(actions: readonly SavedAction[]): ActionProblem | null {
  for (const [index, action] of actions.entries()) {
    if (action.attack) {
      const code = attackProblem(action.attack);
      if (code) return { index, field: 'attack', code };
    }
    for (const [line, damage] of (action.damage ?? []).entries()) {
      const code = damageProblem(damage);
      if (code) return { index, field: 'damage', line, code };
    }
  }
  return null;
}
