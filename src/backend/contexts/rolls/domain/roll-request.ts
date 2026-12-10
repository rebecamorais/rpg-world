import type { RollMode } from '@shared/dice/roll';

/** Where a roll goes: only to who rolled, or to a party's channel. */
export type RollTarget = { kind: 'self' } | { kind: 'party'; partyId: string };

/** What the route receives, with the actor from the server session. */
export interface RollRequest {
  actorId: string;
  characterId?: string;
  target: RollTarget;
  /** `save:DEX`, `skill:stealth`, `check:STR`, `initiative` or `free:<formula>`. */
  what: string;
  mode: RollMode;
  hidden: boolean;
  /** Made by the asker for this one press: ties the answer and the party's event to it. */
  requestId?: string;
}

export const targetText = (target: RollTarget) =>
  target.kind === 'self' ? 'self' : `party:${target.partyId}`;
