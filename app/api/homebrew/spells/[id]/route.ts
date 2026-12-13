import { getApi } from '@api';

import { homebrewSpellUpdateSchema } from '@backend/contexts/homebrew/dnd5e/dnd5e-homebrew-spells';

import { withAuth } from '@shared/http/route-handler';
import { uuidParamsSchema } from '@shared/http/validation';

export const PUT = withAuth(
  async ({ user, params, body }) => {
    const { homebrewApi } = await getApi();
    return homebrewApi.updateSpell(user.id, params.id, body);
  },
  { params: uuidParamsSchema, body: homebrewSpellUpdateSchema },
);

/** Archives: the sheets that have the spell keep it; it leaves the lists. */
export const DELETE = withAuth(
  async ({ user, params }) => {
    const { homebrewApi } = await getApi();
    await homebrewApi.archiveSpell(user.id, params.id);
  },
  { params: uuidParamsSchema },
);
