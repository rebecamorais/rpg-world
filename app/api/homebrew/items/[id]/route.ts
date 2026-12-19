import { getApi } from '@api';

import { homebrewItemUpdateRouteSchema } from '@backend/contexts/homebrew/dnd5e/dnd5e-homebrew-items';

import { withAuth } from '@shared/http/route-handler';
import { uuidParamsSchema } from '@shared/http/validation';

export const PUT = withAuth(
  async ({ user, params, body }) => {
    const { homebrewApi, charactersApi } = await getApi();
    const item = await homebrewApi.updateItem(user.id, params.id, body);
    // An open combat reads the AC again: an edited armor would otherwise wait for its next read
    await charactersApi.announceItemChange(item.key);
    return item;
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
