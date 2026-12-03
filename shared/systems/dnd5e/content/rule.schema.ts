import { z } from 'zod';

/*
 * The rules glossary and its neighbors: glossary entries (`rule`, 5etools `{@variantrule}`), actions
 * (`action`, `{@action}`) and statuses such as Concentration (`status`, `{@status}`). One file per
 * tag, so a later `{@variantrule X}` in any text finds its entry by `contentIdFromName(X)`.
 */

const id = z.string().regex(/^[a-z0-9-]+$/);

/** Rules data of a glossary entry; the rule itself is in the text. */
export const ruleDataSchema = z.object({
  /** Unique within its source, the name as `contentIdFromName` gives it: `cone-area-of-effect`. */
  id,
});

/** What an action takes. `free` costs nothing (End Concentration); `varies` (Cast a Spell, 2014). */
export const ACTION_TIMES = ['action', 'bonus', 'reaction', 'free', 'varies'] as const;

/** Rules data of an action (Dash, Help…). */
export const actionDataSchema = z.object({
  id,
  time: z.enum(ACTION_TIMES),
  /** Other actions of the same source the text points to (Attack → Two-Weapon Fighting). */
  seeAlso: z.array(id).min(1).optional(),
});

/** Rules data of a status (Bloodied, Concentration, Surprised): a state that isn't a condition. */
export const statusDataSchema = z.object({ id });

/** English texts of a glossary entry, an action or a status. */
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
export type RuleText = z.infer<typeof ruleTextSchema>;
