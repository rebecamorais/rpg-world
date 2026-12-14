import type { RollMode, RollResult, RollType } from '@shared/dice/roll';
import { undisclosedParts, undisclosedWhat } from '@shared/dice/undisclosed-action';

import type { ReceiptPayload } from './roll-receipt';
import { type RollTarget, targetText } from './roll-request';

/** Something the roll could be affected by but the app does not apply (rolls design, section 8). */
export interface RollWarning {
  code: string;
  [detail: string]: unknown;
}

/** A roll the server made: everything it knows, before choosing what each audience sees. */
export interface CompletedRoll {
  rollId: string;
  /** The id the asker gave this request, so they know their own roll on the channel. */
  requestId?: string;
  actorId: string;
  characterId: string | null;
  /** NPC sheets are the GM's: their id stays out of the public event (players can't read them). */
  characterIsNpc: boolean;
  target: RollTarget;
  hidden: boolean;
  /** The normalized `what` (`skill:stealth`, `free:1d20 + DEX`). */
  what: string;
  result: RollResult;
  /** The total as shown: damage at least 0 (`displayTotal` of the system). */
  displayTotal: number;
  warnings: RollWarning[];
  /** An attack's critical range when it is not 20 (`{ from: 19, rule: 'improved-critical' }`). */
  critRange?: { from: number; rule: string };
  /** An action's written name and item, from the saved sheet. */
  action?: { label?: string; itemRef?: string };
}

type Parts = RollResult['parts'];
type Markers = NonNullable<RollResult['markers']>;

/** The answer to who rolled: everything, the "not applied" warnings included. */
export interface PrivateRoll {
  rollId: string;
  /** The id the asker gave this request, so they know their own roll on the channel. */
  requestId?: string;
  actorId: string;
  characterId: string | null;
  target: string;
  hidden: boolean;
  what: string;
  type: RollType;
  mode: RollMode;
  parts: Parts;
  markers?: Markers;
  total: number;
  displayTotal: number;
  warnings: RollWarning[];
  /** Whether the party's channel took the event; false for `self` and hidden rolls (nothing sent). */
  published: boolean;
  critRange?: { from: number; rule: string };
  /** A saved action's written name (decision 1 of the owner, 09/12), built by the server. */
  label?: string;
  /** A saved action's item key, so the table sees what was rolled. */
  itemRef?: string;
  /** Only on a hidden roll: what the GM sends back to reveal its total, and until when (ms). */
  receipt?: { token: string; until: number };
}

/**
 * The `roll` event on `party:<id>`: only what everyone at the table may see. No warnings (a
 * condition follows the combat's visibility, and the warning could leak it), no target, no hidden
 * flag, no character name (members have the names they may see from the roster). An NPC's roll
 * says only who rolled, the category, the dice and the total (owner, 2026-12-09): its action or
 * weapon could give the monster away. When in doubt, a field stays out of here.
 */
export interface PublicRoll {
  rollId: string;
  /** The id the asker gave this request, so they know their own roll on the channel. */
  requestId?: string;
  actorId: string;
  characterId: string | null;
  what: string;
  type: RollType;
  mode: RollMode;
  parts: Parts;
  markers?: Markers;
  total: number;
  displayTotal: number;
  /** A saved action's written name, built by the server from the saved sheet. Never an NPC's. */
  label?: string;
  itemRef?: string;
}

/**
 * The `roll` event of a hidden roll the GM chose to show (rolls design, section 9): the total and
 * nothing else, not even what was rolled. The screen says "GM".
 */
export interface RevealedRoll {
  rollId: string;
  revealed: true;
  displayTotal: number;
}

export const toRevealedRoll = ({ rollId, total }: ReceiptPayload): RevealedRoll => ({
  rollId,
  revealed: true,
  displayTotal: total,
});

const copy = <T>(value: T): T => structuredClone(value);

const actionFields = ({ action }: CompletedRoll) => ({
  ...(action?.label && { label: action.label }),
  ...(action?.itemRef && { itemRef: action.itemRef }),
});

export function toPrivateRoll(
  roll: CompletedRoll,
  published: boolean,
  receipt?: PrivateRoll['receipt'],
): PrivateRoll {
  const { result } = roll;
  return {
    rollId: roll.rollId,
    ...(roll.requestId && { requestId: roll.requestId }),
    actorId: roll.actorId,
    characterId: roll.characterId,
    target: targetText(roll.target),
    hidden: roll.hidden,
    what: roll.what,
    type: result.type,
    mode: result.mode,
    parts: copy(result.parts),
    ...(result.markers && { markers: { ...result.markers } }),
    total: result.total,
    displayTotal: roll.displayTotal,
    warnings: copy(roll.warnings),
    published,
    ...(roll.critRange && { critRange: { ...roll.critRange } }),
    ...actionFields(roll),
    ...(receipt && { receipt }),
  };
}

/** Built field by field, never by removing fields from the private answer. */
export function toPublicRoll(roll: CompletedRoll): PublicRoll {
  const { result } = roll;
  return {
    rollId: roll.rollId,
    ...(roll.requestId && { requestId: roll.requestId }),
    actorId: roll.actorId,
    // An NPC's id would only tell players the id of a sheet they can't read (security review)
    characterId: roll.characterIsNpc ? null : roll.characterId,
    what: roll.characterIsNpc ? undisclosedWhat(roll.what) : roll.what,
    type: result.type,
    mode: result.mode,
    parts: copy(roll.characterIsNpc ? undisclosedParts(roll.what, result.parts) : result.parts),
    ...(result.markers && { markers: { ...result.markers } }),
    total: result.total,
    displayTotal: roll.displayTotal,
    ...(roll.characterIsNpc ? {} : actionFields(roll)),
  };
}
