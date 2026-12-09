import type { Character } from '@backend/contexts/characters/domain/entity/Character';
import { DnD5eCharacter } from '@backend/contexts/characters/domain/entity/DnD5eCharacter';

import { evaluate } from '@shared/dice/roll';
import { displayTotal } from '@shared/systems/dnd5e/dice/display-total';
import {
  type ClassLookup,
  type RollSubject,
  SheetRollError,
  sheetRoll,
} from '@shared/systems/dnd5e/dice/sheet-roll';

import { RollError, RollErrorCodes } from '../domain/RollError';
import type { RollWarning } from '../domain/roll-views';
import type { SystemRoll, SystemRollInput, SystemRoller } from '../domain/system-roller';
import { type ConditionRoll, conditionWarnings } from './condition-effects';
import { rollSheetOfCharacter } from './roll-sheet';

export type { ClassLookup };

/** The roll the conditions are checked against, or null when none can affect it. */
function conditionRollOf(subject: RollSubject): ConditionRoll | null {
  switch (subject.kind) {
    case 'save':
      return { kind: 'save', ability: subject.ability };
    case 'initiative':
      return { kind: 'initiative' };
    case 'free':
      return subject.hasD20 ? { kind: 'free' } : null;
    default:
      return { kind: 'check' };
  }
}

const ROUTE_ERRORS = {
  'unknown-roll': RollErrorCodes.UNKNOWN_ROLL,
  unsupported: RollErrorCodes.UNSUPPORTED,
} as const;

/**
 * D&D 5e on the saved sheet (rolls design, sections 3, 4 and 8): the system's `sheetRoll` builds
 * the formula, the engine rolls it here. Nothing is applied for the conditions: they come back as
 * warnings, after the rules' own.
 */
export class Dnd5eRoller implements SystemRoller {
  constructor(private readonly classes: ClassLookup) {}

  roll({ character, what, mode, conditions, random }: SystemRollInput): SystemRoll {
    let prepared;
    try {
      prepared = sheetRoll(rollSheetOfCharacter(asDnd5e(character)), what, {
        classes: this.classes,
      });
    } catch (error) {
      if (error instanceof SheetRollError) throw new RollError(ROUTE_ERRORS[error.code]);
      throw error;
    }
    const result = evaluate(prepared.formula, {
      type: prepared.type,
      mode,
      resolve: prepared.resolve,
      random,
      ...(prepared.minPrincipal && { minPrincipal: prepared.minPrincipal }),
    });
    const conditionRoll = conditionRollOf(prepared.subject);
    const warnings: RollWarning[] = [
      ...prepared.warnings,
      ...(conditionRoll ? conditionWarnings(conditions, conditionRoll) : []),
    ];
    return {
      what: prepared.what,
      result,
      displayTotal: displayTotal(prepared.type, result.total),
      warnings,
    };
  }
}

function asDnd5e(character: Character): DnD5eCharacter {
  if (!(character instanceof DnD5eCharacter)) {
    throw new Error(`not a D&D 5e sheet: ${character.system}`);
  }
  return character;
}
