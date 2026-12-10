import { RollError, RollErrorCodes } from '../domain/RollError';
import type { SlidingWindowLimiter } from '../domain/rate-limit';
import type { RollFactsRepo } from '../domain/roll-facts.repo';
import type { RollPublisher } from '../domain/roll-publisher.service';
import type { RollReceipts } from '../domain/roll-receipt';
import { toRevealedRoll } from '../domain/roll-views';

interface RevealDeps {
  limiter: SlidingWindowLimiter;
  receipts: RollReceipts;
  facts: RollFactsRepo;
  publisher: RollPublisher;
}

export interface RevealRequest {
  actorId: string;
  partyId: string;
  receipt: string;
}

/**
 * `POST /api/parties/:id/rolls/reveal` (rolls design, section 9): shows the table the total of a
 * hidden roll, and only the total. The receipt must be genuine and in time, of this party, held by
 * who rolled it, and that person must still be the party's GM now, not only when they rolled.
 * Nothing is stored, so the same receipt works again until it expires: the total is the same, and
 * the clients keep each `rollId` once.
 */
export class RevealRollUseCase {
  constructor(private readonly deps: RevealDeps) {}

  async execute({ actorId, partyId, receipt }: RevealRequest): Promise<{ published: boolean }> {
    const limit = this.deps.limiter.take(actorId);
    if (!limit.ok) {
      throw new RollError(RollErrorCodes.RATE_LIMITED, {
        retryAfter: Math.ceil(limit.retryAfterMs / 1000),
      });
    }
    const rolled = this.deps.receipts.read(receipt);
    if (rolled.partyId !== partyId || rolled.actorId !== actorId) {
      throw new RollError(RollErrorCodes.REVEAL_FORBIDDEN);
    }
    const { party } = await this.deps.facts.load({ actorId, partyId });
    if (!party || party.gmId !== actorId) throw new RollError(RollErrorCodes.REVEAL_FORBIDDEN);

    const published = await this.deps.publisher
      .publish(partyId, toRevealedRoll(rolled))
      .catch(() => false);
    return { published };
  }
}
