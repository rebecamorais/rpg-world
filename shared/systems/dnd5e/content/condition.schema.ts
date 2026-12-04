import { z } from 'zod';

/** One effect of a 2014 exhaustion level (SRD 5.1, "Exhaustion" table). */
export const exhaustionEffectSchema = z.enum([
  'ability-check-disadvantage',
  'speed-halved',
  'attack-disadvantage',
  'saving-throw-disadvantage',
  'hp-max-halved',
  'speed-zero',
  'death',
]);

/**
 * What exhaustion does, by edition.
 * - `table` (2014): `levels[n]` are the effects gained at level n + 1. A creature suffers its
 *   level's effects and those of every lower level.
 * - `per-level` (2024): each level takes `d20TestPenalty` from every D20 Test and
 *   `speedPenaltyFt` feet from Speed; the creature dies at `deathAt`.
 */
export const exhaustionRulesSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('table'),
    levels: z.array(z.array(exhaustionEffectSchema).min(1)).length(6),
  }),
  z.object({
    kind: z.literal('per-level'),
    d20TestPenalty: z.number().int().positive(),
    speedPenaltyFt: z.number().int().positive(),
    deathAt: z.number().int().min(1).max(6),
  }),
]);

/** Rules data of a condition, the same in every language. */
export const conditionDataSchema = z
  .object({
    /** Unique within its source, e.g. `frightened`. */
    id: z.string().regex(/^[a-z0-9-]+$/),
    /** Only exhaustion has levels. Left out for the others. */
    maxLevel: z.number().int().min(1).max(6).optional(),
    /** Only exhaustion: what each level does. */
    exhaustion: exhaustionRulesSchema.optional(),
  })
  .refine(
    ({ exhaustion, maxLevel }) =>
      exhaustion === undefined ||
      (maxLevel !== undefined &&
        (exhaustion.kind === 'table'
          ? exhaustion.levels.length === maxLevel
          : exhaustion.deathAt <= maxLevel)),
    { message: 'exhaustion effects must fit maxLevel', path: ['exhaustion'] },
  );

/** English texts of a condition. */
export const conditionTextSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(1),
});

/** Texts of a condition in a translated language: a field may be missing or "" (see spells). */
export const conditionTranslationSchema = z
  .object({ name: z.string(), description: z.string() })
  .partial();

export type ExhaustionEffect = z.infer<typeof exhaustionEffectSchema>;
export type ExhaustionRules = z.infer<typeof exhaustionRulesSchema>;
export type ConditionData = z.infer<typeof conditionDataSchema>;
export type ConditionText = z.infer<typeof conditionTextSchema>;
export type ConditionTranslation = z.infer<typeof conditionTranslationSchema>;
