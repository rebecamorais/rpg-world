import { useMemo } from 'react';

import { type PressedDice, diceIn } from '@frontend/components/rolls/roll-request';
import { useLoadedCharacter } from '@frontend/context/CharacterContext';
import { useCharacterSpells } from '@frontend/hooks/useCharacterSpells';
import { useClassContents } from '@frontend/hooks/useClassResources';
import { type InventoryItem, useInventory } from '@frontend/hooks/useInventory';
import { loadedClasses, rollClassIds } from '@frontend/lib/dnd5e/class-contents';
import { rollLocally } from '@frontend/lib/rolls/dnd5e/local-roll';

import type { RollMode } from '@shared/dice/roll';
import type { CarriedStack, SheetAction } from '@shared/systems/dnd5e/actions/action-lifecycle';
import type { WeaponItem } from '@shared/systems/dnd5e/actions/generated-actions';
import {
  attackBonus,
  battleActions,
  damageText,
  rollText,
} from '@shared/systems/dnd5e/dice/action-roll';
import {
  SheetRollError,
  checkDisplay,
  rollSheetOf,
  sheetRoll,
  sheetRules,
} from '@shared/systems/dnd5e/dice/sheet-roll';
import { resolveSpellMechanics } from '@shared/systems/dnd5e/dice/spell-mechanics';
import {
  type RollSpell,
  castLevelsOf,
  criticalFits,
  spellLineWhat,
  spellcastingOf,
} from '@shared/systems/dnd5e/dice/spell-roll';

import type { DamageLine } from './ActionCards';

/** A spell's damage or healing line as the Battle shows it, at one slot level. */
interface SpellLine {
  what: string;
  kind: 'damage' | 'healing';
  /** Null on healing. */
  damageType: string | null;
  /** The line's own formula at this level, before the ability modifier ("8d6"). */
  formula: string;
  addAbility: boolean;
  /**
   * What the button rolls ("1d8+3") and as a critical; null when the line can't roll here: it
   * adds the spellcasting modifier and the sheet has no ability to cast with.
   */
  text: string | null;
  criticalText: string | null;
  /** The engine rolls this line as a critical: its doubled dice are within its limit. */
  criticalFits: boolean;
  dice: PressedDice[];
}

/** What a spell with `mechanics` rolls at one slot level (a cantrip's: the character's). */
export interface SpellAtLevel {
  /** How many darts, rays or beams: each makes the attack and rolls the lines on its own. */
  projectiles: number;
  lines: SpellLine[];
}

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
  const classIds = rollClassIds(sheet);
  const {
    contents,
    loading: classLoading,
    failed: classFailed,
  } = useClassContents(character.edition ?? '2014', classIds);
  const backpack = useInventory(characterId);
  const { inventory } = backpack;
  const {
    spells: sheetSpells,
    isSuccess: spellsLoaded,
    error: spellsError,
  } = useCharacterSpells(characterId, {
    enabled: withSpells,
  });

  const rolls = useMemo(() => {
    const classes = loadedClasses(contents);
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
      // The served block only: a damaged entry has none, and its salvaged parts never roll
      ...(spell.mechanics && !spell.homebrew?.invalid && { mechanics: spell.mechanics }),
    }));
    const spellByKey = new Map(spells.map((spell) => [spell.key, spell]));
    const spellOf = (key: string) => spellByKey.get(key) ?? null;
    // A damaged sheet below level 1 casts as level 1; the screen says the same level it rolls
    const castingLevel = Math.max(1, Math.trunc(sheet.level) || 1);
    const spellAt = (key: string, slotLevel: number): SpellAtLevel | null => {
      const spell = spellOf(key);
      if (!spell?.mechanics || spell.invalid) return null;
      let resolved;
      try {
        resolved = resolveSpellMechanics(spell.mechanics, {
          spellLevel: spell.level,
          slotLevel,
          characterLevel: castingLevel,
        });
      } catch (error) {
        if (error instanceof RangeError) return null;
        throw error;
      }
      return {
        projectiles: resolved.projectiles,
        lines: resolved.effects.map((effect, line) => {
          const what = spellLineWhat(key, effect.kind, line, slotLevel);
          let prepared;
          try {
            prepared = sheetRoll(sheet, what, { classes, spells: spellOf });
          } catch (error) {
            if (!(error instanceof SheetRollError)) throw error;
            prepared = null;
          }
          // The engine's own limit, doubled: a critical it would refuse is not offered
          const criticalOk = prepared !== null && criticalFits(prepared.formula);
          return {
            what,
            kind: effect.kind,
            damageType: effect.damageType,
            formula: effect.formula,
            addAbility: effect.addAbility,
            text: prepared && rollText(prepared),
            criticalText: prepared && criticalOk ? rollText(prepared, { critical: true }) : null,
            criticalFits: criticalOk,
            dice: diceIn(effect.formula),
          };
        }),
      };
    };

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
      /** The slot levels a spell of this level can be cast at here; none for a cantrip. */
      castLevelsOf: (spellLevel: number) => castLevelsOf(sheet, rules, spellLevel),
      /** A spell's damage and healing at a slot level; null without `mechanics` (or a bad level). */
      spellAt,
      /** The character's level: a cantrip grows with it. */
      characterLevel: castingLevel,
      /** The class data is still on its way: no spellcasting can be told apart from not yet known. */
      castingLoading: classLoading,
      castingFailed: classFailed,
      rollLocal: (what: string, mode: RollMode) =>
        rollLocally(sheet, what, mode, { classes, stacks, items, spells: spellOf }),
    };
  }, [
    sheet,
    contents,
    classLoading,
    classFailed,
    inventory,
    sheetSpells,
    spellsLoaded,
    spellsError,
  ]);
  return { ...rolls, backpack };
}
