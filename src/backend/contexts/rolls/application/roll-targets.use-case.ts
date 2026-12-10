import { RollError, RollErrorCodes } from '../domain/RollError';
import type { SlidingWindowLimiter } from '../domain/rate-limit';
import type { RollTargetsRepo, TargetParty } from '../domain/roll-targets.repo';

/** A party the Battle may roll to, and whether its combat has this character. */
export interface RollTargetView {
  partyId: string;
  name: string;
  /** This person runs it: there they may roll hidden. */
  gm: boolean;
  combat: boolean;
  inCombat: boolean;
}

/**
 * `GET /api/characters/:id/roll-targets` (plan of #366, decision 6): the parties this person may
 * roll this character to, by the same table as `authorizeRoll` (rolls design, section 7). The
 * owner of a player character: the parties where they are an active member and it is brought; the
 * GM: the parties they run that it is brought to, and for their own NPC every party they run. The
 * roll route still checks every roll: this list only keeps the picker from offering a party the
 * route would refuse. Limited per person, before any read: the picker asks again on every notice
 * and every 30 s, so the limit is generous and only stops a loop.
 */
export class RollTargetsUseCase {
  constructor(
    private readonly repo: RollTargetsRepo,
    private readonly limiter: SlidingWindowLimiter,
  ) {}

  async execute({
    actorId,
    characterId,
  }: {
    actorId: string;
    characterId: string;
  }): Promise<RollTargetView[]> {
    const limit = this.limiter.take(actorId);
    if (!limit.ok) {
      throw new RollError(RollErrorCodes.RATE_LIMITED, {
        retryAfter: Math.ceil(limit.retryAfterMs / 1000),
      });
    }
    const character = await this.repo.character(characterId);
    if (!character) throw new RollError(RollErrorCodes.CHARACTER_NOT_FOUND);
    const isOwner = character.ownerId === actorId;

    let parties: TargetParty[];
    if (character.kind === 'npc') {
      parties = isOwner ? await this.repo.gmParties(actorId) : [];
    } else {
      const [asPlayer, asGm] = await Promise.all([
        isOwner ? this.repo.playerParties(actorId, characterId) : [],
        this.repo.gmParties(actorId, characterId),
      ]);
      const seen = new Set<string>();
      parties = [...asPlayer, ...asGm].filter((p) => !seen.has(p.partyId) && seen.add(p.partyId));
    }

    // One read per party, in parallel: a person is at a handful of parties. The player's side is
    // the `encounter_turns` function, one party per call; batching it needs a new function
    return Promise.all(
      parties.map(async (party) => ({
        partyId: party.partyId,
        name: party.name,
        gm: party.gmId === actorId,
        ...(await this.repo.combatOf(party.partyId, characterId, party.gmId === actorId)),
      })),
    );
  }
}
