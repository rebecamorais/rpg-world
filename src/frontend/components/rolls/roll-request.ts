import type { RollMode } from '@shared/dice/roll';

export type D20Mode = Exclude<RollMode, 'critical'>;

export interface PressedDice {
  faces: number;
  count: number;
}

export const ONE_D20: readonly PressedDice[] = [{ faces: 20, count: 1 }];

/** The dice written in a formula: "2d6 + d4". */
export const diceIn = (formula: string): PressedDice[] =>
  [...formula.matchAll(/(\d*)d(\d+)/gi)].map(([, count, faces]) => ({
    faces: Number(faces),
    count: Number(count || 1),
  }));

/** One press of a roll button: what to roll and how the screen names it. */
export interface RollPress {
  what: string;
  /** The name of the roll on screen ("Stealth"), for the result and the announcement. */
  title: string;
  /** Only for damage (`critical`) and a roll without a d20 (`normal`); else the picked one. */
  mode?: RollMode;
  /** The dice it will roll, to show while it does; one d20 when absent. Only a picture. */
  dice?: readonly PressedDice[];
  /** An attack's action id, so its damage can be marked critical after a critical hit. */
  actionId?: string;
}

/** A press with everything that was true when it was made. */
export interface RollRequest extends RollPress {
  mode: RollMode;
  /** The picked mode this roll used up, to give back when there is no result. */
  spentMode?: D20Mode;
  /** This action's damage was already marked critical when this was pressed. */
  foundMark?: boolean;
  /** The party it goes to, or null for only this person. */
  party: { id: string; name: string } | null;
  /** Rolled by the GM of that party for their own eyes. */
  hidden?: boolean;
  /** The party whose combat this character is in, when the roll goes there. */
  combatParty?: string;
}

/** What every roll button needs from the screen it is on. */
export interface Roller {
  roll: (press: RollPress) => void;
  /** The `what` whose dice are still in the air, if any. */
  pending: string | null;
  /** The d20 mode of the next roll. */
  mode: D20Mode;
  /** The marked party's name, or null for only me. */
  party: string | null;
  /** The next roll is the GM's alone, even with a party marked. */
  hidden?: boolean;
}
