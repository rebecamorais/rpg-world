import { z } from 'zod';

import { SKILL_KEYS, type SkillKey } from '../constants/skill';
import type { AttributeKey } from '../types';

const id = z.string().regex(/^[a-z0-9-]+$/);

const ABILITIES = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'] as const satisfies AttributeKey[];
const ability = z.enum(ABILITIES);
const skill = z.enum(SKILL_KEYS as [SkillKey, ...SkillKey[]]);

/** Rules data of a background, the same in every language. */
export const backgroundDataSchema = z.object({
  /** Unique within its source, and the id the sheet saves, e.g. `acolyte`. */
  id,
  /** SRD 5.2 only: +2 to one and +1 to another, or +1 to all three. */
  abilityScores: z.array(ability).length(3).optional(),
  /** SRD 5.2 only: the Origin feat, in the same book's feats, and its spell list when it has one. */
  feat: z.object({ id, spellList: id.optional() }).optional(),
  skills: z.array(skill).min(1),
  /** Ids of tools in the same book's items. */
  tools: z.array(id),
  /** Tools picked by the player: so many of one kind (Soldier: a gaming set). */
  toolChoice: z
    .object({ count: z.number().int().min(1), from: z.array(z.enum(['gaming-set'])).min(1) })
    .optional(),
  /** SRD 5.1 only: how many standard languages the player picks. */
  languages: z.object({ anyStandard: z.number().int().min(1) }).optional(),
});

/**
 * English texts of a background: the whole book entry (proficiencies, equipment, feature and
 * suggested characteristics) as Markdown. Equipment stays text until the sheet uses it.
 */
export const backgroundTextSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(1),
});

/** Texts in a translated language: any field may be missing or "" (see spells). */
export const backgroundTranslationSchema = z
  .object({ name: z.string(), description: z.string() })
  .partial();

export type BackgroundData = z.infer<typeof backgroundDataSchema>;
export type BackgroundText = z.infer<typeof backgroundTextSchema>;
