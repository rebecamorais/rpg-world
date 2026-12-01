import { z } from 'zod';

import type { AttributeKey } from '../types';

const id = z.string().regex(/^[a-z0-9-]+$/);

const ABILITIES = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'] as const satisfies AttributeKey[];
const ability = z.enum(ABILITIES);

/** The four kinds of feat of the SRD 5.2; the SRD 5.1 has no categories. */
const FEAT_CATEGORIES = ['origin', 'general', 'fighting-style', 'epic-boon'] as const;

/** What a character needs before taking the feat; every field given must hold. */
const prerequisiteSchema = z.object({
  /** Character level. */
  level: z.number().int().min(1).optional(),
  /** At least one of these minimums (Grappler 2024: Strength or Dexterity 13). */
  abilities: z
    .array(z.partialRecord(ability, z.number().int().min(1)))
    .min(1)
    .optional(),
  /** A class feature the character must have, e.g. `fighting-style`. */
  feature: id.optional(),
  /** The Spellcasting or Pact Magic feature (Boon of Spell Recall). */
  spellcasting: z.literal(true).optional(),
});

/** Rules data of a feat, the same in every language. */
export const featDataSchema = z.object({
  /** Unique within its source, e.g. `magic-initiate`. */
  id,
  /** Only in the SRD 5.2. */
  category: z.enum(FEAT_CATEGORIES).optional(),
  prerequisite: prerequisiteSchema.optional(),
  /** The feat can be taken more than once (Ability Score Improvement, Magic Initiate, Skilled). */
  repeatable: z.literal(true).optional(),
  /**
   * Ability increase the feat gives: +1 to one of `from`, up to `max` (20, or 30 for Epic Boons).
   * With `split`, +2 to one or +1 to two instead (Ability Score Improvement).
   */
  abilityIncrease: z
    .object({
      from: z.array(ability).min(1),
      max: z.number().int().min(1),
      split: z.literal(true).optional(),
    })
    .optional(),
  /** Spell lists the player picks one from (Magic Initiate: cleric, druid or wizard). */
  spellLists: z.array(id).min(1).optional(),
  /** Proficiencies the player picks: `count` among skills and tools (Skilled). */
  proficiencyChoice: z
    .object({
      count: z.number().int().min(1),
      from: z.array(z.enum(['skill', 'tool'])).min(1),
    })
    .optional(),
});

/** English texts of a feat. */
export const featTextSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(1),
});

/** Texts in a translated language: any field may be missing or "" (see spells). */
export const featTranslationSchema = z
  .object({ name: z.string(), description: z.string() })
  .partial();

export type FeatData = z.infer<typeof featDataSchema>;
export type FeatText = z.infer<typeof featTextSchema>;
