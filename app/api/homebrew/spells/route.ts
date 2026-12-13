import { z } from 'zod';

import { getApi } from '@api';

import { homebrewSpellInputSchema } from '@backend/contexts/homebrew/dnd5e/dnd5e-homebrew-spells';

import { withAuth } from '@shared/http/route-handler';
import { parseInput } from '@shared/http/validation';

const listQuerySchema = z.object({ archived: z.enum(['true', 'false']).optional() });

/** The signed-in person's homebrew spells; `?archived=true` brings the archived ones too. */
export const GET = withAuth(async ({ req, user }) => {
  const { archived } = parseInput(listQuerySchema, Object.fromEntries(req.nextUrl.searchParams));
  const { homebrewApi } = await getApi();
  return homebrewApi.listSpells(user.id, archived === 'true');
});

export const POST = withAuth(
  async ({ user, body }) => {
    const { homebrewApi } = await getApi();
    return homebrewApi.createSpell(user.id, body);
  },
  { body: homebrewSpellInputSchema, status: 201 },
);
