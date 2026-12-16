import type { Character } from '@backend/contexts/characters/domain/entity/Character';
import { DnD5eCharacter } from '@backend/contexts/characters/domain/entity/DnD5eCharacter';

import { evaluate } from '@shared/dice/roll';
import type { WeaponItem } from '@shared/systems/dnd5e/actions/generated-actions';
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

/** The item catalog the actions read (the items context's catalog is one). */
export interface ItemLookup {
  find(key: string): WeaponItem | null;
}

const NO_ITEMS: ItemLookup = { find: () => null };

/** The roll the conditions are checked against, or null when none can affect it. */
function conditionRollOf(subject: RollSubject): ConditionRoll | null {
  switch (subject.kind) {
    case 'save':
      return { kind: 'save', ability: subject.ability };
    case 'initiative':
      return { kind: 'initiative' };
    case 'free':
      return subject.hasD20 ? { kind: 'free' } : null;
    case 'attack':
      return { kind: 'attack' };
    case 'damage':
      return null;
    default:
      return { kind: 'check' };
  }
}

const ROUTE_ERRORS = {
  'unknown-roll': RollErrorCodes.UNKNOWN_ROLL,
  'item-not-equipped': RollErrorCodes.ITEM_NOT_EQUIPPED,
  'item-data-invalid': RollErrorCodes.ITEM_DATA_INVALID,
  'spell-not-known': RollErrorCodes.SPELL_NOT_KNOWN,
  'spell-data-invalid': RollErrorCodes.SPELL_DATA_INVALID,
  'no-spellcasting-ability': RollErrorCodes.NO_SPELLCASTING_ABILITY,
} as const;

/**
 * D&D 5e on the saved sheet (rolls design, sections 3, 4 and 8): the system's `sheetRoll` builds
 * the formula, the engine rolls it here. Nothing is applied for the conditions: they come back as
 * warnings, after the rules' own.
 */
export class Dnd5eRoller implements SystemRoller {
  constructor(
    private readonly classes: ClassLookup,
    private readonly items: ItemLookup = NO_ITEMS,
  ) {}

  roll({ character, what, mode, conditions, stacks, spell, random }: SystemRollInput): SystemRoll {
    let prepared;
    try {
      prepared = sheetRoll(rollSheetOfCharacter(asDnd5e(character)), what, {
        classes: this.classes,
        stacks,
        // A homebrew weapon came with its stack; an SRD one is in the files
        items: (ref) => stacks.find((stack) => stack.ref === ref)?.item ?? this.items.find(ref),
        // The one spell the request names, read from the sheet's own list with the facts
        spells: (key) => (spell?.key === key ? spell : null),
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
      ...(prepared.critThreshold && { critThreshold: prepared.critThreshold }),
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
      ...(prepared.critRange && { critRange: prepared.critRange }),
      ...(prepared.action && { action: prepared.action }),
    };
  }
}

function asDnd5e(character: Character): DnD5eCharacter {
  if (!(character instanceof DnD5eCharacter)) {
    throw new Error(`not a D&D 5e sheet: ${character.system}`);
  }
  return character;
}
