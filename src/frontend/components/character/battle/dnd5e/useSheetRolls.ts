import { useMemo } from 'react';

import { diceIn } from '@frontend/components/rolls/roll-request';
import { useLoadedCharacter } from '@frontend/context/CharacterContext';
import { useCharacterSpells } from '@frontend/hooks/useCharacterSpells';
import { useClassResources } from '@frontend/hooks/useClassResources';
import { type InventoryItem, useInventory } from '@frontend/hooks/useInventory';
import { rollLocally } from '@frontend/lib/rolls/dnd5e/local-roll';

import type { RollMode } from '@shared/dice/roll';
import type { CarriedStack, SheetAction } from '@shared/systems/dnd5e/actions/action-lifecycle';
import type { WeaponItem } from '@shared/systems/dnd5e/actions/generated-actions';
import { attackBonus, battleActions, damageText } from '@shared/systems/dnd5e/dice/action-roll';
import {
  type ClassLookup,
  checkDisplay,
  rollSheetOf,
  sheetRules,
} from '@shared/systems/dnd5e/dice/sheet-roll';
import { type RollSpell, spellcastingOf } from '@shared/systems/dnd5e/dice/spell-roll';

import type { DamageLine } from './ActionCards';

/**
 * The backpack as the actions see it. Actions name an item by its key alone (`gen:<key>:…`), so
 * only stacks with no base take part: a stack whose base was chosen (an armor, today) never stands
 * in for another.
 */
export function actionStacks(entries: readonly InventoryItem[]) {
  const plain = entries.filter((e) => e.base === null);
  const stacks: CarriedStack[] = plain.map((e) => ({ ref: e.ref, equipped: e.equipped }));
  const byRef = new Map(plain.flatMap((e) => (e.item ? [[e.ref, e.item] as const] : [])));
  return { stacks, byRef };
}

/**
 * The sheet on screen as the rolls read it (plan of #366, decision 4): the same `rollSheetOf`,
 * `checkDisplay` and `battleActions` the server uses, with the class content the Status already
 * loads and the character's own containers. The numbers shown are the ones the route adds, and a
 * local roll sums the same.
 */
export function useSheetRolls(
  characterId: string,
  /** Read the sheet's spells: only once the Spells group is opened (the spellbook may have them). */
  { spells: withSpells = false }: { spells?: boolean } = {},
) {
  const character = useLoadedCharacter();
  const sheet = useMemo(() => rollSheetOf(character), [character]);
  const {
    content,
    loading: classLoading,
    failed: classFailed,
  } = useClassResources(character.edition ?? '2014', sheet.classId);
  const { inventory } = useInventory(characterId);
  const {
    spells: sheetSpells,
    isSuccess: spellsLoaded,
    error: spellsError,
  } = useCharacterSpells(characterId, {
    enabled: withSpells,
  });

  return useMemo(() => {
    // The rules only ever ask for the sheet's own class, in its rule edition: the one loaded here
    const classes: ClassLookup = { resources: () => content };
    const entries = inventory?.items ?? [];
    const { stacks, byRef } = actionStacks(entries);
    const items = (ref: string): WeaponItem | null => byRef.get(ref) ?? null;
    const rules = sheetRules(sheet, classes);
    const actions: SheetAction[] = battleActions(sheet, rules, { stacks, items });
    const spells: RollSpell[] = sheetSpells.map((spell) => ({
      key: spell.id,
      name: spell.name,
      level: spell.level,
      prepared: spell.isPrepared === true,
      ...(spell.homebrew?.invalid && { invalid: true }),
    }));
    const spellByKey = new Map(spells.map((spell) => [spell.key, spell]));
    const spellOf = (key: string) => spellByKey.get(key) ?? null;

    return {
      /** The backpack has loaded, so `actions` is the whole list. */
      ready: inventory !== undefined,
      actions,
      /** The item behind an action, from the backpack (its name and properties). */
      itemOf: (ref: string | undefined) => (ref ? (byRef.get(ref) ?? null) : null),
      attackBonusOf: (action: SheetAction) => attackBonus(sheet, action, rules, { stacks, items }),
      damageOf: (action: SheetAction): DamageLine[] =>
        (action.damage ?? []).map((line, index) => {
          const what = `action:${action.id}:damage:${index}`;
          const textOf = (critical: boolean) =>
            damageText(sheet, what, rules, { stacks, items }, { critical });
          return {
            what,
            text: textOf(false),
            criticalText: textOf(true),
            type: line.type,
            dice: diceIn(line.formula),
            versatile: !!line.versatile,
          };
        }),
      display: (what: string) => checkDisplay(sheet, what, { classes }),
      /** The spells on the sheet, as the roll reads them, once they have loaded. */
      spells,
      /** The same spells as the spellbook shows them (name, level, concentration, ritual). */
      sheetSpells,
      spellsReady: spellsLoaded,
      /** The list could not be read. */
      spellsFailed: spellsError != null,
      spellName: (key: string) => spellByKey.get(key)?.name ?? null,
      /** The spell attack and save DC; null when the sheet has nothing to cast with. */
      casting: spellcastingOf(sheet, rules),
      /** The class data is still on its way: no spellcasting can be told apart from not yet known. */
      castingLoading: classLoading,
      castingFailed: classFailed,
      rollLocal: (what: string, mode: RollMode) =>
        rollLocally(sheet, what, mode, { classes, stacks, items, spells: spellOf }),
    };
  }, [
    sheet,
    content,
    classLoading,
    classFailed,
    inventory,
    sheetSpells,
    spellsLoaded,
    spellsError,
  ]);
}
