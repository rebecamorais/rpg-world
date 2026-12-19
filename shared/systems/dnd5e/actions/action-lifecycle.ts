import type { Edition } from '../content/editions';
import type { AttributeKey } from '../types';
import { type GeneratedAction, type WeaponItem, generateActions } from './generated-actions';
import type { SavedAction } from './saved-actions';

/*
 * Which actions a sheet has, by the lifecycle table of the rolls design (section 6): the link is
 * the item's key (`itemRef`), never the backpack row, because undoing a removal recreates the row.
 * The Battle tab (#366) and the Backpack read the same answer.
 */

/** A stack in one of the character's own containers (never the party chest). */
export interface CarriedStack {
  ref: string;
  equipped: boolean;
}

export type SheetAction =
  ({ kind: 'generated' } & GeneratedAction) | ({ kind: 'saved' } & SavedAction);

/**
 * Why a saved action is in "actions without an item": it has none (Unarmed Strike), its item is
 * not in the character's containers (removed, or moved away), or the content no longer has it.
 */
export type OrphanReason = 'no-item' | 'not-carried' | 'unknown-item';

interface ActionContext {
  saved: readonly SavedAction[];
  /** Generated ids the person hid. */
  hidden: readonly string[];
  attributes: Record<AttributeKey, number>;
  /** The sheet's active weapon proficiencies, by id (`effectiveProficiencies`). */
  weaponProficiencies: readonly string[];
  /** The edition of the Monk's Martial Arts when the sheet's class is Monk (`generateActions`). */
  martialArts?: Edition | null;
}

/**
 * The actions of one item, as the Backpack edits them: its generated ones, each saying whether it
 * is hidden and which saved action replaces it, and the saved ones tied to it.
 */
export function itemActions(item: WeaponItem, context: ActionContext) {
  const saved = context.saved.filter((action) => action.itemRef === item.key);
  const generated = generateActions(item, context).map((action) => ({
    ...action,
    hidden: context.hidden.includes(action.id),
    replacedBy: saved.find((s) => s.replaces === action.id)?.id,
  }));
  return { generated, saved };
}

/**
 * What the Battle shows and what the Backpack lists as "actions without an item". The Battle: for
 * each equipped weapon (once, however many stacks), its generated actions but the hidden and the
 * replaced ones, then the saved ones tied to it; then the saved ones with no item. A saved action
 * whose `replaces` points to a generated one that no longer exists still counts as its own.
 */
export function actionsOnSheet({
  stacks,
  catalog,
  ...context
}: ActionContext & {
  stacks: readonly CarriedStack[];
  catalog: (ref: string) => WeaponItem | null;
}): { battle: SheetAction[]; orphans: { action: SavedAction; reason: OrphanReason }[] } {
  const carried = new Set(stacks.map((s) => s.ref));
  const equipped = [...new Set(stacks.filter((s) => s.equipped).map((s) => s.ref))];

  const battle: SheetAction[] = [];
  for (const ref of equipped) {
    const item = catalog(ref);
    if (!item) continue;
    const { generated, saved } = itemActions(item, context);
    for (const action of generated) {
      if (action.hidden || action.replacedBy) continue;
      const { hidden: _, replacedBy: __, ...rest } = action;
      battle.push({ kind: 'generated', ...rest });
    }
    for (const action of saved) battle.push({ kind: 'saved', ...action });
  }
  for (const action of context.saved) {
    if (!action.itemRef) battle.push({ kind: 'saved', ...action });
  }

  const orphans: { action: SavedAction; reason: OrphanReason }[] = [];
  for (const action of context.saved) {
    const reason: OrphanReason | null = !action.itemRef
      ? 'no-item'
      : !catalog(action.itemRef)
        ? 'unknown-item'
        : carried.has(action.itemRef)
          ? null
          : 'not-carried';
    if (reason) orphans.push({ action, reason });
  }
  return { battle, orphans };
}
