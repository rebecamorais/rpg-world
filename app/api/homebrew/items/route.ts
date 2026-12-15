import { z } from 'zod';

import { getApi } from '@api';

import { homebrewItemInputSchema } from '@backend/contexts/homebrew/dnd5e/dnd5e-homebrew-items';

import { withAuth } from '@shared/http/route-handler';
import { parseInput } from '@shared/http/validation';

const listQuerySchema = z.object({ archived: z.enum(['true', 'false']).optional() });

/** The signed-in person's homebrew items; `?archived=true` brings the archived ones too. */
export const GET = withAuth(async ({ req, user }) => {
  const { archived } = parseInput(listQuerySchema, Object.fromEntries(req.nextUrl.searchParams));
  const { homebrewApi } = await getApi();
  return homebrewApi.listItems(user.id, archived === 'true');
});

export const POST = withAuth(
  async ({ user, body }) => {
    const { homebrewApi } = await getApi();
    return homebrewApi.createItem(user.id, body);
  },
  { body: homebrewItemInputSchema, status: 201 },
);
