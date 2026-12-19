import type { Character } from '@backend/contexts/characters/domain/entity/Character';
import type { ItemDto } from '@backend/contexts/items/domain/item.repo';
import type { SpellDto } from '@backend/contexts/spells/domain/repository/spells.repo';

import type { RandomSource } from '@shared/dice/random';
import type { RollMode, RollResult } from '@shared/dice/roll';

import type { RollWarning } from './roll-views';

/** A stack in one of the character's own containers: the item's key and whether it is equipped. */
export interface CarriedStack {
  ref: string;
  equipped: boolean;
  /**
   * A homebrew item, read with the stack (RLS: only what the actor may see). SRD items come from
   * the files instead; a homebrew stack whose item can't be read has none, and rolls nothing.
   */
  item?: ItemDto;
}

/** A spell on the sheet, read with the facts (RLS): the one a spell roll names. */
export interface SheetSpell {
  key: string;
  name: string;
  level: number;
  prepared: boolean;
  /** A homebrew spell whose saved data no longer passes the schema. */
  invalid?: boolean;
  /** Its damage and healing as served (a validated block); never a damaged entry's leftovers. */
  mechanics?: SpellDto['mechanics'];
}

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
  /** The stacks in the character's own containers (never the party chest), for its actions. */
  stacks: CarriedStack[];
  /** The spell a `spell:` roll names, if the sheet has it and the actor may read it. */
  spell?: SheetSpell | null;
  random?: RandomSource;
}

/** What a system rolled, before the route chooses who sees what. */
export interface SystemRoll {
  /** The `what` as the route answers it (`skill:stealth`, `free:1d20 + DEX`). */
  what: string;
  result: RollResult;
  displayTotal: number;
  warnings: RollWarning[];
  /** An attack's critical range when it is not 20: only for who rolled. */
  critRange?: { from: number; rule: string };
  /** An action's written name and item, built here from the saved sheet, never by the client. */
  action?: { label?: string; itemRef?: string };
}

/**
 * How one game system reads a `what` on its saved sheet and rolls it with the dice engine. Throws
 * a `RollError` for a `what` it does not know and a `DiceError` for what the engine refuses.
 */
export interface SystemRoller {
  roll(input: SystemRollInput): SystemRoll;
}
