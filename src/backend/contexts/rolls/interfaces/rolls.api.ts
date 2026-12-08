import type { RollsContext } from '..';
import type { RollRequest } from '../domain/roll-request';

export const makeRollsApi = (rollsContext: RollsContext) => ({
  roll: (request: RollRequest) => rollsContext.roll(request),
});
