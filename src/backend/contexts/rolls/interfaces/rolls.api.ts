import type { RollsContext } from '..';
import type { RevealRequest } from '../application/reveal-roll.use-case';
import type { RollRequest } from '../domain/roll-request';

export const makeRollsApi = (rollsContext: RollsContext) => ({
  roll: (request: RollRequest) => rollsContext.roll(request),
  /** The answer to a request of `actorId` that got lost on the way. Never rolls. */
  recall: (requestId: string, actorId: string) => rollsContext.recall(actorId, requestId),
  /** Shows the party the total of a hidden roll of who asks. */
  reveal: (request: RevealRequest) => rollsContext.reveal(request),
  /** The parties `actorId` may roll this character to, with their combat. */
  targets: (characterId: string, actorId: string) => rollsContext.targets({ actorId, characterId }),
});
