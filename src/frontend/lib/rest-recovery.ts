import {
  type ClassResourcesContent,
  type ResourceBox,
  recoveryOn,
} from '@shared/systems/dnd5e/class-resources';
import { type HitDicePool, longRestHitDice, recoverHitDice } from '@shared/systems/dnd5e/hit-dice';
import { magicSystemOf } from '@shared/systems/dnd5e/magic-system';
import { pactSlotsOf, setPactUsed } from '@shared/systems/dnd5e/pact-slots';
import { effectiveState } from '@shared/systems/dnd5e/sheet-values';
import type { DnD5eCharacter } from '@shared/systems/dnd5e/types';

/**
 * What a rest gives back by itself, as one change to the sheet, and the checklist items it
 * covers (ids from `buildRestChecklist`). Spending hit dice stays with the player: it's a choice.
 * Pact slots come back on either rest (SRD 5.1 p. 47, SRD 5.2.1 p. 71) when the sheet keeps them on
 * their own; in the ordinary slots, the app doesn't guess which are the pact's.
 * `content` is the Pact Magic class's, for the pact slots; `pools` are the sheet's hit dice by type.
 * `boxes` give each box's size and recovery; how much is used is read from `character`.
 */
export function restRecovery(
  rest: 'short' | 'long',
  character: DnD5eCharacter,
  boxes: ResourceBox[],
  pools: readonly HitDicePool[],
  content: ClassResourcesContent | null = null,
): { fields: Partial<DnD5eCharacter>; items: string[] } {
  const fields: Partial<DnD5eCharacter> = {};
  const items: string[] = [];

  if (rest === 'long') {
    fields.hpCurrent = Math.max(character.hpCurrent ?? 0, character.hpMax ?? 0);
    items.push('full-hp');
    // Both books: the marks go back to zero when you regain any hit points
    if (character.hpCurrent <= 0 && fields.hpCurrent > 0) {
      fields.deathSaves = { successes: 0, failures: 0 };
    }

    const back = longRestHitDice(character.level, character.edition);
    // From what the sheet shows: spent dice a lower level hides don't hold the recovery back
    fields.hitDice = recoverHitDice(character.hitDice, pools, back);
    items.push('hit-dice-back');

    if (magicSystemOf(character) === 'slots') {
      const slots = Object.entries(character.spellSlots ?? {});
      if (slots.some(([, slot]) => slot?.max > 0)) {
        fields.spellSlots = Object.fromEntries(
          slots.map(([level, slot]) => [level, { ...slot, used: 0 }]),
        );
        items.push('spell-slots');
      }
    } else if ((character.spellPoints?.max ?? 0) > 0) {
      fields.spellPoints = { current: character.spellPoints!.max, max: character.spellPoints!.max };
      items.push('spell-points');
    }
  }

  const pact = pactSlotsOf(character, content);
  const pactBack = pact?.separate && pact.recovery.some((recovery) => recovery.rest === rest);
  if (pactBack) items.push('pact-slots');
  const resources = {
    ...character.resources,
    ...(pactBack && setPactUsed(content, () => 0)(character).resources),
  };
  for (const box of boxes) {
    const amount = recoveryOn(box, rest);
    if (amount === null || box.max === null) continue;
    const state = resources[box.key] ?? { used: 0 };
    const used = amount === 'all' ? 0 : Math.max(0, effectiveState(state.used, box.max) - amount);
    resources[box.key] = { ...state, used };
    items.push(`box:${box.key}`);
  }
  if (pactBack || items.some((id) => id.startsWith('box:'))) fields.resources = resources;

  return { fields, items };
}
