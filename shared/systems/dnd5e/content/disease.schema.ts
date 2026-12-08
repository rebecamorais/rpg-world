import { z } from 'zod';

/*
 * Diseases of the SRD (Cackle Fever, Sewer Plague, Sight Rot): a state a creature catches, with
 * its rules in the text. The SRD 5.1 prints them in "Diseases", the SRD 5.2.1 in "Contagions".
 */

/** Rules data of a disease; what it does is in the text. */
export const diseaseDataSchema = z.object({
  /** Unique within its source, the name as `contentIdFromName` gives it: `cackle-fever`. */
  id: z.string().regex(/^[a-z0-9-]+$/),
});

/** English texts of a disease. `type` is the SRD 5.2.1 subtitle ("Magical Contagion"). */
export const diseaseTextSchema = z.object({
  name: z.string().min(1),
  type: z.string().min(1).optional(),
  description: z.string().min(1),
});

/** Texts in a translated language: any field may be missing or "" (see spells). */
export const diseaseTranslationSchema = z
  .object({ name: z.string(), type: z.string(), description: z.string() })
  .partial();

export type DiseaseData = z.infer<typeof diseaseDataSchema>;
export type DiseaseText = z.infer<typeof diseaseTextSchema>;
