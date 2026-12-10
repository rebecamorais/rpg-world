import { z } from 'zod';

import type { RollTarget } from '../domain/roll-request';

const PARTY_TARGET = /^party:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

// `free:` plus the engine's 120 characters, with room for the other prefixes
const WHAT_MAX = 140;

const targetSchema = z.string().transform((value, ctx): RollTarget => {
  if (value === 'self') return { kind: 'self' };
  const party = PARTY_TARGET.exec(value);
  if (party) return { kind: 'party', partyId: party[1].toLowerCase() };
  ctx.addIssue({ code: 'custom', message: 'target must be self or party:<uuid>' });
  return z.NEVER;
});

/** `POST /api/parties/:id/rolls/reveal`: only the receipt; the total is the one signed in it. */
export const revealBodySchema = z.strictObject({ receipt: z.string().min(1).max(2_000) });

/**
 * `POST /api/rolls` (rolls design, section 7): what to roll and where, never the numbers. The mode
 * is chosen before rolling. Unknown fields are refused.
 */
export const rollBodySchema = z.strictObject({
  characterId: z.uuid().optional(),
  target: targetSchema,
  what: z.string().min(1).max(WHAT_MAX),
  mode: z.enum(['normal', 'advantage', 'disadvantage', 'critical']),
  hidden: z.boolean().default(false),
  requestId: z.uuid().optional(),
});
