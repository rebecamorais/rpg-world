import { z } from 'zod';

/**
 * A weapon mastery property (SRD 5.2 only): Cleave, Graze, Nick, Push, Sap, Slow, Topple, Vex.
 * Each 2024 weapon names one in `mastery` (see `item.schema.ts`); what it does is in the text.
 */
export const weaponMasteryDataSchema = z.object({
  /** Unique within its source, e.g. `cleave`. */
  id: z.string().regex(/^[a-z0-9-]+$/),
});

/** English texts of a mastery property. */
export const weaponMasteryTextSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(1),
});

/** Texts in a translated language: any field may be missing or "" (see spells). */
export const weaponMasteryTranslationSchema = z
  .object({ name: z.string(), description: z.string() })
  .partial();

export type WeaponMasteryData = z.infer<typeof weaponMasteryDataSchema>;
export type WeaponMasteryText = z.infer<typeof weaponMasteryTextSchema>;
export type WeaponMasteryTranslation = z.infer<typeof weaponMasteryTranslationSchema>;
