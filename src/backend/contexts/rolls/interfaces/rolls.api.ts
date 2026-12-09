import type { RollsContext } from '..';
import type { RollRequest } from '../domain/roll-request';

export const makeRollsApi = (rollsContext: RollsContext) => ({
  roll: (request: RollRequest) => rollsContext.roll(request),
  /** The parties `actorId` may roll this character to, with their combat. */
  targets: (characterId: string, actorId: string) => rollsContext.targets({ actorId, characterId }),
});
