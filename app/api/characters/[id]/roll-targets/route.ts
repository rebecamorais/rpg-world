import { getApi } from '@api';

import { withAuth } from '@shared/http/route-handler';
import { uuidParamsSchema } from '@shared/http/validation';

/**
 * The parties this person may roll this character to, and whether each has a combat with it
 * (plan of #366, decision 6). Read as the person (RLS); a sheet they don't read is 404, as in
 * `POST /api/rolls`. Never cached: membership and combats change while the sheet is open.
 */
export const GET = withAuth(
  async ({ user, params }) => {
    const { rollsApi } = await getApi();
    return rollsApi.targets(params.id, user.id);
  },
  { params: uuidParamsSchema },
);
