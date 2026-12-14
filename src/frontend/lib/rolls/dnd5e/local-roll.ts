import type { RandomSource } from '@shared/dice/random';
import { type RollMode, evaluate } from '@shared/dice/roll';
import type { CarriedStack } from '@shared/systems/dnd5e/actions/action-lifecycle';
import type { WeaponItem } from '@shared/systems/dnd5e/actions/generated-actions';
import { displayTotal } from '@shared/systems/dnd5e/dice/display-total';
import { type ClassLookup, type RollSheet, sheetRoll } from '@shared/systems/dnd5e/dice/sheet-roll';
import type { SpellSource } from '@shared/systems/dnd5e/dice/spell-roll';

import type { HistoryEntry } from '../roll-history';

/** A roll made in this browser: never checked by the server, never sent to a party. */
export type LocalRoll = Omit<HistoryEntry, 'at' | 'origin' | 'who'> & { local: true };

/**
 * Rolls on the sheet on screen with the same `sheetRoll` the server uses, so the same sheet and
 * the same dice give the same sum (plan of #366, decision 14). Only after the person asks: when
 * the route failed, and always in the demo. No condition warnings: there is no party here.
 */
export function rollLocally(
  sheet: RollSheet,
  what: string,
  mode: RollMode,
  {
    classes,
    stacks,
    items,
    spells,
    random,
    newId = () => crypto.randomUUID(),
  }: {
    classes: ClassLookup;
    stacks: readonly CarriedStack[];
    items: (ref: string) => WeaponItem | null;
    /** The sheet's spells, for a spell attack. */
    spells?: SpellSource;
    random?: RandomSource;
    newId?: () => string;
  },
): LocalRoll {
  const prepared = sheetRoll(sheet, what, { classes, stacks, items, spells });
  const result = evaluate(prepared.formula, {
    type: prepared.type,
    mode,
    resolve: prepared.resolve,
    ...(random && { random }),
    ...(prepared.minPrincipal && { minPrincipal: prepared.minPrincipal }),
    ...(prepared.critThreshold && { critThreshold: prepared.critThreshold }),
  });
  return {
    id: `local:${newId()}`,
    local: true,
    what: prepared.what,
    type: result.type,
    mode: result.mode,
    parts: result.parts,
    ...(result.markers && { markers: result.markers }),
    total: result.total,
    displayTotal: displayTotal(result.type, result.total),
    warnings: prepared.warnings,
    ...(prepared.critRange && { critRange: prepared.critRange }),
    ...(prepared.action?.label && { label: prepared.action.label }),
    ...(prepared.action?.itemRef && { itemRef: prepared.action.itemRef }),
  };
}
