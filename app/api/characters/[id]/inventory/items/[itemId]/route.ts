import { getApi } from '@api';

import {
  characterItemBodySchema,
  inventoryItemParamsSchema,
  localeQuerySchema,
} from '@backend/contexts/characters/interfaces/characters.schemas';

import { withAuth } from '@shared/http/route-handler';
import { parseInput } from '@shared/http/validation';

/**
 * Changes an entry: `{ delta, key }` adds to the quantity in the database and answers the new
 * quantity (a repeated key applies once); `{ quantity }` sets the absolute value (older clients);
 * `{ equipped }` marks the stack as at hand, or not; `{ armorBase, key }` says which armor one of a
 * generic magic armor ("Armor, +1") is made of, and answers that one's entry (its own stack).
 */
export const PATCH = withAuth(
  async ({ req, user, body, params }) => {
    const { charactersApi } = await getApi();
    if ('armorBase' in body) {
      const { locale } = parseInput(
        localeQuerySchema,
        Object.fromEntries(req.nextUrl.searchParams),
      );
      return charactersApi.setItemArmorBase(
        params.id,
        user.id,
        params.itemId,
        { base: body.armorBase, key: body.key },
        locale,
      );
    }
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
