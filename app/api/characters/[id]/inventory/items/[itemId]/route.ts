import { getApi } from '@api';

import {
  characterItemBodySchema,
  inventoryItemParamsSchema,
} from '@backend/contexts/characters/interfaces/characters.schemas';

import { withAuth } from '@shared/http/route-handler';

/**
 * Changes an entry: `{ delta, key }` adds to the quantity in the database and answers the new
 * quantity (a repeated key applies once); `{ quantity }` sets the absolute value (older clients);
 * `{ equipped }` marks the stack as at hand, or not.
 */
export const PATCH = withAuth(
  async ({ user, body, params }) => {
    const { charactersApi } = await getApi();
    if ('equipped' in body) {
      return charactersApi.setItemEquipped(params.id, user.id, params.itemId, body.equipped);
    }
    if ('delta' in body) {
      return charactersApi.changeItemQuantity(params.id, user.id, params.itemId, body);
    }
    await charactersApi.setItemQuantity(params.id, user.id, params.itemId, body.quantity);
    return null; // → 204 No Content
  },
  { params: inventoryItemParamsSchema, body: characterItemBodySchema },
);

export const DELETE = withAuth(
  async ({ user, params }) => {
    const { charactersApi } = await getApi();
    await charactersApi.removeItem(params.id, user.id, params.itemId);
    return null; // → 204 No Content
  },
  { params: inventoryItemParamsSchema },
);
