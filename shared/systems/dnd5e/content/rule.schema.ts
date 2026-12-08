import { z } from 'zod';

/*
 * The rules glossary and its neighbors: glossary entries (`rule`, 5etools `{@variantrule}`), actions
 * (`action`, `{@action}`), statuses such as Concentration (`status`, `{@status}`) and the special
 * senses (`sense`, `{@sense}`). One file per tag, so a later `{@variantrule X}` in any text finds
 * its entry by `contentIdFromName(X)`.
 */

const id = z.string().regex(/^[a-z0-9-]+$/);

/** Rules data of a glossary entry; the rule itself is in the text. */
export const ruleDataSchema = z.object({
  /** Unique within its source, the name as `contentIdFromName` gives it: `cone-area-of-effect`. */
  id,
});

/** What an action takes. `free` costs nothing (End Concentration); `varies` (Cast a Spell, 2014). */
const ACTION_TIMES = ['action', 'bonus', 'reaction', 'free', 'varies'] as const;

/** Rules data of an action (Dash, Help…). */
export const actionDataSchema = z.object({
  id,
  time: z.enum(ACTION_TIMES),
  /** Other actions of the same source the text points to (Attack → Two-Weapon Fighting). */
  seeAlso: z.array(id).min(1).optional(),
});

/** Rules data of a status (Bloodied, Concentration, Surprised): a state that isn't a condition. */
export const statusDataSchema = z.object({ id });

/**
 * Rules data of a special sense (Blindsight, Darkvision, Tremorsense, Truesight). The ids are the
 * keys of a creature's `senses`.
 */
export const senseDataSchema = z.object({ id });

/** English texts of a glossary entry, an action, a status or a sense. */
export const ruleTextSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(1),
});

/** Texts in a translated language: any field may be missing or "" (see spells). */
export const ruleTranslationSchema = z
  .object({ name: z.string(), description: z.string() })
  .partial();

export type RuleData = z.infer<typeof ruleDataSchema>;
export type ActionData = z.infer<typeof actionDataSchema>;
export type ActionTime = (typeof ACTION_TIMES)[number];
export type StatusData = z.infer<typeof statusDataSchema>;
export type SenseData = z.infer<typeof senseDataSchema>;
export type RuleText = z.infer<typeof ruleTextSchema>;
