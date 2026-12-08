import { RollError, RollErrorCodes } from './RollError';
import type { RollTarget } from './roll-request';

/**
 * What the route read, as the actor (RLS), before rolling: the character (when the roll is for
 * one), the target party (when the target is one), and whether the actor is the GM of a party the
 * character is brought to (for `self`).
 */
export interface RollFacts {
  character: { ownerId: string; kind: 'pc' | 'npc' } | null;
  party: {
    gmId: string | null;
    actorIsActiveMember: boolean;
    /** Whether the character is in the party's `party_characters`. */
    characterBrought: boolean;
  } | null;
  actorGmsACharacterParty: boolean;
}

interface Asking {
  actorId: string;
  target: RollTarget;
  hidden: boolean;
}

/**
 * Actor, character, party and role together (rolls design, section 7, B2). Throws when the roll is
 * not allowed; returns nothing when it is. Rolling never grants editing the sheet.
 *
 * - A GM's NPC counts as brought to every party they run: NPCs are never in `party_characters`,
 *   they are the GM's own sheets (plan, decision 4).
 * - `self` with someone else's character needs the actor to be the GM of a party it is brought to.
 * - `hidden` is only for the party's GM rolling to that party; anyone else gets 403, not a public roll.
 */
export function authorizeRoll({ actorId, target, hidden }: Asking, facts: RollFacts): void {
  const party = target.kind === 'party' ? facts.party : null;
  const isGm = party !== null && party.gmId !== null && party.gmId === actorId;

  if (hidden && !isGm) throw new RollError(RollErrorCodes.HIDDEN_FORBIDDEN);
  if (!allowed(actorId, target, facts, isGm)) throw new RollError(RollErrorCodes.FORBIDDEN);
}

function allowed(actorId: string, target: RollTarget, facts: RollFacts, isGm: boolean): boolean {
  const { character, party } = facts;
  if (target.kind === 'self') {
    return character === null || character.ownerId === actorId || facts.actorGmsACharacterParty;
  }
  if (party === null) return false;
  if (character === null) return isGm || party.actorIsActiveMember;

  const isOwner = character.ownerId === actorId;
  if (isGm) return party.characterBrought || (character.kind === 'npc' && isOwner);
  return isOwner && party.actorIsActiveMember && party.characterBrought;
}
