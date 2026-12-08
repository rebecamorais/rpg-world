import { z } from 'zod';

/*
 * Traps and hazards of the SRD. A trap is in a place (Hidden Pit, Falling Net); a hazard comes from
 * the environment or the body (Extreme Cold, Falling, Suffocation). How they work is in the text.
 */

const id = z.string().regex(/^[a-z0-9-]+$/);

/** SRD 5.2.1: how dangerous the trap is for a tier of play ("Nuisance" or "Deadly"). */
const ratingSchema = z.object({
  tier: z.number().int().min(1).max(4),
  threat: z.enum(['nuisance', 'deadly']),
});

/**
 * Rules data of a trap. The SRD 5.1 sorts traps into mechanical and magical; the SRD 5.2.1 gives a
 * threat per tier and a duration (`special` ends as its text says: "Until the stone stops rolling").
 */
export const trapDataSchema = z.union([
  z.object({ id, kind: z.enum(['mechanical', 'magical']) }).strict(),
  z
    .object({
      id,
      rating: z.array(ratingSchema).min(1),
      duration: z.enum(['instant', 'special']),
    })
    .strict(),
]);

/** English texts of a trap. `trigger` and `duration` (the printed line) only in 2024. */
export const trapTextSchema = z.object({
  name: z.string().min(1),
  trigger: z.string().min(1).optional(),
  duration: z.string().min(1).optional(),
  description: z.string().min(1),
});

/** Texts in a translated language: any field may be missing or "" (see spells). */
export const trapTranslationSchema = z
  .object({ name: z.string(), trigger: z.string(), duration: z.string(), description: z.string() })
  .partial();

/** Rules data of a hazard. `environmental`: the SRD 5.2.1 "Environmental Effects" (Deep Water…). */
export const hazardDataSchema = z
  .object({ id, environmental: z.literal(true).optional() })
  .strict();

/** English texts of a hazard. */
export const hazardTextSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(1),
});

export const hazardTranslationSchema = z
  .object({ name: z.string(), description: z.string() })
  .partial();

export type TrapData = z.infer<typeof trapDataSchema>;
export type TrapText = z.infer<typeof trapTextSchema>;
export type HazardData = z.infer<typeof hazardDataSchema>;
export type HazardText = z.infer<typeof hazardTextSchema>;
