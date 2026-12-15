import { getApi } from '@api';

import { homebrewItemUpdateRouteSchema } from '@backend/contexts/homebrew/dnd5e/dnd5e-homebrew-items';

import { withAuth } from '@shared/http/route-handler';
import { uuidParamsSchema } from '@shared/http/validation';

export const PUT = withAuth(
  async ({ user, params, body }) => {
    const { homebrewApi } = await getApi();
    return homebrewApi.updateItem(user.id, params.id, body);
  },
  { params: uuidParamsSchema, body: homebrewItemUpdateRouteSchema },
);

/** Archives: the sheets that use the item keep it; it leaves the lists. */
export const DELETE = withAuth(
  async ({ user, params }) => {
    const { homebrewApi } = await getApi();
    await homebrewApi.archiveItem(user.id, params.id);
  },
  { params: uuidParamsSchema },
);
