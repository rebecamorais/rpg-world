/*
 * Stable ids of the generated actions (rolls design, section 6, M4): `gen:<itemRef>:<form>`, with
 * the item's full content key, so the 2014 dagger and the 2024 dagger never share an id and the
 * same item always gives the same ids, also after an undone removal.
 */

export type ActionForm = 'melee' | 'ranged' | 'thrown';

/** A well-formed generated action id; the item key part is the one `ITEM_KEY` accepts. */
export const GENERATED_ACTION_ID =
  /^gen:(dnd5e:[a-z0-9.-]+:item:[a-z0-9-]+):(melee|ranged|thrown)$/;

export const generatedActionId = (itemRef: string, form: ActionForm) => `gen:${itemRef}:${form}`;

export function parseGeneratedActionId(id: string): { itemRef: string; form: ActionForm } | null {
  const match = GENERATED_ACTION_ID.exec(id);
  return match ? { itemRef: match[1], form: match[2] as ActionForm } : null;
}
