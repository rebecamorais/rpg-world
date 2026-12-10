import { z } from 'zod';

import type { PublicRoll, RevealedRoll } from '@backend/contexts/rolls/domain/roll-views';

const sign = z.union([z.literal(1), z.literal(-1)]);

const part = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('dice'),
    sign,
    count: z.number().int(),
    faces: z.number().int(),
    rolls: z.array(z.number().int()),
    subtotal: z.number().int(),
    principal: z
      .object({
        kept: z.number().int(),
        natural: z.number().int(),
        minimum: z
          .object({ from: z.number().int(), to: z.number().int(), reason: z.string() })
          .optional(),
      })
      .optional(),
  }),
  z.object({
    kind: z.literal('tag'),
    sign,
    tag: z.string(),
    label: z.string(),
    value: z.number().int(),
  }),
  z.object({ kind: z.literal('number'), sign, value: z.number().int() }),
]);

/**
 * The `roll` event of a party's channel (`PublicRoll`), as the client accepts it: anything else is
 * dropped, and fields it does not know (a `warnings` that should never be there) are stripped, so
 * nothing outside the public shape reaches the screen.
 */
const publicRollSchema = z.object({
  rollId: z.string().min(1),
  requestId: z.string().optional(),
  actorId: z.string().min(1),
  characterId: z.string().nullable(),
  what: z.string().min(1).max(140),
  type: z.enum(['check', 'save', 'attack', 'damage', 'free']),
  mode: z.enum(['normal', 'advantage', 'disadvantage', 'critical']),
  parts: z.array(part).max(20),
  markers: z
    .object({ natural20: z.boolean(), natural1: z.boolean(), critical: z.boolean() })
    .optional(),
  total: z.number().int(),
  displayTotal: z.number().int(),
  label: z.string().max(60).optional(),
  itemRef: z.string().max(200).optional(),
}) satisfies z.ZodType<PublicRoll>;

/** A hidden roll the GM chose to show: the total, whatever else came with it is dropped. */
const revealedRollSchema = z.object({
  rollId: z.string().min(1),
  revealed: z.literal(true),
  displayTotal: z.number().int(),
}) satisfies z.ZodType<RevealedRoll>;

/** The event as the screen may show it, or null when it is not a well-formed `roll`. */
export function readPublicRoll(payload: unknown): PublicRoll | RevealedRoll | null {
  const revealed = revealedRollSchema.safeParse(payload);
  if (revealed.success) return revealed.data;
  const parsed = publicRollSchema.safeParse(payload);
  return parsed.success ? parsed.data : null;
}
