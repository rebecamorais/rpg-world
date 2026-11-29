import { z } from 'zod';

import type { AttributeKey } from '../types';

const id = z.string().regex(/^[a-z0-9-]+$/);

const ABILITIES = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'] as const satisfies AttributeKey[];
const ability = z.enum(ABILITIES);

const SIZES = ['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan'] as const;

/** Ability Score Increase (SRD 5.1 only; in 5.2 it comes from the background). */
const abilityBonusesSchema = z.object({
  fixed: z.partialRecord(ability, z.number().int().min(1)),
  /** "Two other ability scores of your choice increase by 1" (Half-Elf). */
  choose: z
    .object({
      count: z.number().int().min(1),
      amount: z.number().int().min(1),
      from: z.array(ability).min(1),
    })
    .optional(),
});

/** Languages the race speaks (SRD 5.1 only); `anyStandard` is how many more the player picks. */
const languagesSchema = z.object({
  fixed: z.array(id),
  anyStandard: z.number().int().min(1).optional(),
});

/** A subrace of the SRD 5.1 (Hill Dwarf…): what it adds to its race. */
const subraceSchema = z.object({
  id,
  abilityBonuses: abilityBonusesSchema.optional(),
  /** Replaces the race's languages when present (High Elf's Extra Language). */
  languages: languagesSchema.optional(),
  traits: z.array(id),
});

/** Rules data of a race (SRD 5.1) or species (SRD 5.2), the same in every language. */
export const speciesDataSchema = z.object({
  /** Unique within its source, and the id the sheet saves, e.g. `half-elf`. */
  id,
  /** Two when the player picks (the 2024 Human and Tiefling: Small or Medium). */
  size: z.array(z.enum(SIZES)).min(1),
  /** Walking speed, in feet. */
  speed: z.number().int().min(0),
  /** Range in feet; left out when the species has none. */
  darkvision: z.number().int().min(1).optional(),
  abilityBonuses: abilityBonusesSchema.optional(),
  languages: languagesSchema.optional(),
  /** Trait ids, in the book's order; their texts are in the i18n file. */
  traits: z.array(id),
  subraces: z.array(subraceSchema).optional(),
});

const traitTextSchema = z.object({ name: z.string().min(1), description: z.string().min(1) });
const traitTranslationSchema = z.object({ name: z.string(), description: z.string() }).partial();

/** English texts of a race or species. */
export const speciesTextSchema = z.object({
  name: z.string().min(1),
  traits: z.record(z.string(), traitTextSchema),
  subraces: z
    .record(
      z.string(),
      z.object({ name: z.string().min(1), traits: z.record(z.string(), traitTextSchema) }),
    )
    .optional(),
});

/** Texts in a translated language: any field may be missing or "" (see spells). */
export const speciesTranslationSchema = z
  .object({
    name: z.string(),
    traits: z.record(z.string(), traitTranslationSchema),
    subraces: z.record(
      z.string(),
      z
        .object({ name: z.string(), traits: z.record(z.string(), traitTranslationSchema) })
        .partial(),
    ),
  })
  .partial();

export type SpeciesData = z.infer<typeof speciesDataSchema>;
export type SpeciesText = z.infer<typeof speciesTextSchema>;
