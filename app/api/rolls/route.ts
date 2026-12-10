import { z } from 'zod';

import { getApi } from '@api';

import { rollBodySchema } from '@backend/contexts/rolls/interfaces/rolls.schemas';

import { withAuth } from '@shared/http/route-handler';
import { parseInput } from '@shared/http/validation';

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

const recallSchema = z.object({ requestId: z.uuid() });

/**
 * The answer to one's own recent roll whose connection dropped, by the id sent with it. It never
 * rolls. A 404 only says this server instance doesn't hold it, not that nothing was rolled. In
 * this file on purpose: the answers are held in memory, and another route may run elsewhere.
 */
export const GET = withAuth(async ({ user, req }) => {
  const { requestId } = parseInput(recallSchema, Object.fromEntries(req.nextUrl.searchParams));
  const { rollsApi } = await getApi();
  return rollsApi.recall(requestId, user.id);
});
