import { getApi } from '@api';

import { rollBodySchema } from '@backend/contexts/rolls/interfaces/rolls.schemas';

import { withAuth } from '@shared/http/route-handler';

/**
 * Rolls on the saved sheet (rolls design, sections 7 and 8): the client sends what to roll and
 * where, never the numbers. Stores nothing. With a party target and not hidden, the server itself
 * publishes the public `roll` event to `party:<id>`; clients can't (no INSERT policy on the channel).
 */
export const POST = withAuth(
  async ({ user, body }) => {
    const { rollsApi } = await getApi();
    return rollsApi.roll({ actorId: user.id, ...body });
  },
  { body: rollBodySchema },
);
