import type { RollMode } from '@shared/dice/roll';

/** One press of a die button: what to roll, how the screen names it, and where it was pressed. */
export interface RollRequest {
  what: string;
  /** The name of the roll on screen ("Stealth"), for the result and the announcement. */
  title: string;
  /** Only for damage (`critical`) and the free roll without a d20 (`normal`); else the picker's. */
  mode?: RollMode;
  anchor: HTMLElement;
  /** An attack's action id, so its damage can be marked critical after a critical hit. */
  actionId?: string;
}

/** What every list of die buttons needs from the Battle. */
export interface Roller {
  roll: (request: RollRequest) => void;
  /** The `what` whose roll is on its way, if any. */
  pending: string | null;
  /** The d20 mode of the next roll. */
  mode: 'normal' | 'advantage' | 'disadvantage';
  /** The marked party's name, or null for only me. */
  party: string | null;
}
