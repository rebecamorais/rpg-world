import { getApi } from '@api';

import { partyParamsSchema } from '@backend/contexts/parties/interfaces/parties.schemas';
import { revealBodySchema } from '@backend/contexts/rolls/interfaces/rolls.schemas';

import { withAuth } from '@shared/http/route-handler';

/**
 * The GM shows the table the total of a roll they made hidden, by its signed receipt (rolls design,
 * section 9). Never rolls and stores nothing; only who rolled, and only while still the GM.
 */
export const POST = withAuth(
  async ({ user, params, body }) => {
    const { rollsApi } = await getApi();
    return rollsApi.reveal({
      actorId: user.id,
      partyId: params.partyId,
      receipt: body.receipt,
    });
  },
  { params: partyParamsSchema, body: revealBodySchema },
);
