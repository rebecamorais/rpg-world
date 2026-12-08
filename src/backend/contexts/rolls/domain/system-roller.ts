import type { Character } from '@backend/contexts/characters/domain/entity/Character';

import type { RandomSource } from '@shared/dice/random';
import type { RollMode, RollResult } from '@shared/dice/roll';

import type { RollWarning } from './roll-views';

/** A condition of a combat participant, as `encounter_participants.conditions` keeps it. */
export interface ParticipantCondition {
  /** A content key: `dnd5e:srd-5.2:condition:prone`. */
  key: string;
  level?: number | null;
}

export interface SystemRollInput {
  character: Character;
  what: string;
  mode: RollMode;
  /**
   * The character's conditions in the target party's combat (rolls design, section 8, R2). Empty
   * with `self`: there is no party, nothing is read.
   */
  conditions: ParticipantCondition[];
  random?: RandomSource;
}

/** What a system rolled, before the route chooses who sees what. */
export interface SystemRoll {
  /** The `what` as the route answers it (`skill:stealth`, `free:1d20 + DEX`). */
  what: string;
  result: RollResult;
  displayTotal: number;
  warnings: RollWarning[];
}

/**
 * How one game system reads a `what` on its saved sheet and rolls it with the dice engine. Throws
 * a `RollError` for a `what` it does not know and a `DiceError` for what the engine refuses.
 */
export interface SystemRoller {
  roll(input: SystemRollInput): SystemRoll;
}
