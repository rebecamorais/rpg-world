import { z } from 'zod';

import { SKILL_KEYS, type SkillKey } from '../constants/skill';

const id = z.string().regex(/^[a-z0-9-]+$/);
const skill = z.enum(SKILL_KEYS as [SkillKey, ...SkillKey[]]);

/** What a character needs before picking the option; every field given must hold. */
const prerequisiteSchema = z.object({
  /** Level in the class that offers the option (Warlock, for invocations). */
  level: z.number().int().min(1).optional(),
  /** The Pact Boon the character took (SRD 5.1). */
  pact: z.enum(['blade', 'chain', 'tome']).optional(),
  /** Another option the character must have, e.g. `pact-of-the-blade` (SRD 5.2). */
  invocation: id.optional(),
  /** A spell the character must know, e.g. `eldritch-blast` (SRD 5.1). */
  spell: id.optional(),
  /** A known Warlock cantrip that deals damage, or deals damage via an attack roll (SRD 5.2). */
  cantrip: z.enum(['damage', 'attack-roll']).optional(),
});

/**
 * Rules data of a class option (Eldritch Invocation, Metamagic, Fighting Style, Pact Boon), the
 * same in every language.
 */
export const optionalFeatureDataSchema = z.object({
  /** Unique within its source, e.g. `agonizing-blast`. */
  id,
  /**
   * The option categories, as 5etools codes them and as `classes.json` lists them in `choices`:
   * `EI`, `MM`, `PB`, `FS:F`, `FS:P`, `FS:R`…
   */
  categories: z.array(z.string().min(1)).min(1),
  prerequisite: prerequisiteSchema.optional(),
  /**
   * Fixed spells the option grants: at will, once per long rest (`daily: 1`) or only as a ritual.
   * Whether the daily cast spends a Warlock spell slot (2014) or not (2024) is in the text. Spells
   * the player picks (Pact of the Tome) stay in the text.
   */
  spells: z
    .array(
      z.object({
        id,
        daily: z.literal(1).optional(),
        ritual: z.literal(true).optional(),
      }),
    )
    .min(1)
    .optional(),
  /** Sorcery points a Metamagic option costs; `spell-level` is the spell's level, at least 1. */
  cost: z
    .object({ sorceryPoints: z.union([z.number().int().min(1), z.literal('spell-level')]) })
    .optional(),
  /** Skill proficiencies the option gives (Beguiling Influence). */
  skills: z.array(skill).min(1).optional(),
  /** A feat of this category the option gives (Lessons of the First Ones: an Origin feat). */
  featChoice: z.literal('origin').optional(),
});

/** English texts of a class option. */
export const optionalFeatureTextSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(1),
});

/** Texts in a translated language: any field may be missing or "" (see spells). */
export const optionalFeatureTranslationSchema = z
  .object({ name: z.string(), description: z.string() })
  .partial();

export type OptionalFeatureData = z.infer<typeof optionalFeatureDataSchema>;
export type OptionalFeatureText = z.infer<typeof optionalFeatureTextSchema>;
