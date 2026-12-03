import { z } from 'zod';

const id = z.string().regex(/^[a-z0-9-]+$/);

/**
 * The SRD 5.1 splits languages into standard and exotic, plus the secret ones a class gives
 * (Druidic, Thieves' Cant); the SRD 5.2 into standard and rare, the secret ones among the rare.
 */
const LANGUAGE_TYPES = ['standard', 'exotic', 'secret', 'rare'] as const;

/** Rules data of a language, the same in every language of the interface. */
export const languageDataSchema = z.object({
  /** Unique within its source, e.g. `deep-speech`; in the SRD 5.1 the id the sheet saves. */
  id,
  type: z.enum(LANGUAGE_TYPES),
  /** The language whose script it is written in (SRD 5.1 only; Deep Speech has none). */
  script: id.optional(),
  /** Dialects that understand each other (Primordial: Aquan, Auran, Ignan, Terran). */
  dialects: z.array(id).min(1).optional(),
});

/** English texts of a language: its name and the names of its dialects. */
export const languageTextSchema = z.object({
  name: z.string().min(1),
  dialects: z.record(id, z.string().min(1)).optional(),
});

/** Texts in a translated language: any field may be missing or "" (see spells). */
export const languageTranslationSchema = z
  .object({ name: z.string(), dialects: z.record(id, z.string()) })
  .partial();

export type LanguageData = z.infer<typeof languageDataSchema>;
export type LanguageText = z.infer<typeof languageTextSchema>;
