import {
  type ClassResourcesContent,
  type ResourceBox,
  recoveryOn,
} from '@shared/systems/dnd5e/class-resources';
import { longRestHitDice, readHitDice } from '@shared/systems/dnd5e/hit-dice';
import { magicSystemOf } from '@shared/systems/dnd5e/magic-system';
import { pactSlotsOf, setPactUsed } from '@shared/systems/dnd5e/pact-slots';
import { effectiveState } from '@shared/systems/dnd5e/sheet-values';
import type { DnD5eCharacter } from '@shared/systems/dnd5e/types';

/**
 * What a rest gives back by itself, as one change to the sheet, and the checklist items it
 * covers (ids from `buildRestChecklist`). Spending hit dice stays with the player: it's a choice.
 * Pact slots come back on either rest (SRD 5.1 p. 47, SRD 5.2.1 p. 71) when the sheet keeps them on
 * their own; in the ordinary slots, the app doesn't guess which are the pact's.
 * `content` is the class's, for the pact slots.
 * `boxes` give each box's size and recovery; how much is used is read from `character`.
 */
export function restRecovery(
  rest: 'short' | 'long',
  character: DnD5eCharacter,
  boxes: ResourceBox[],
  content: ClassResourcesContent | null = null,
): { fields: Partial<DnD5eCharacter>; items: string[] } {
  const fields: Partial<DnD5eCharacter> = {};
  const items: string[] = [];

  if (rest === 'long') {
    fields.hpCurrent = Math.max(character.hpCurrent ?? 0, character.hpMax ?? 0);
    items.push('full-hp');

    const back = longRestHitDice(character.level, character.edition);
    const { die, spent } = readHitDice(character.hitDice, character.level);
    // From what the sheet shows: spent dice a lower level hides don't hold the recovery back
    const stillSpent = Math.max(effectiveState(spent, character.level) - back, 0);
    fields.hitDice = { ...(die && { die }), spent: stillSpent };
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
    const used = amount === 'all' ? 0 : Math.max(0, state.used - amount);
    resources[box.key] = { ...state, used };
    items.push(`box:${box.key}`);
  }
  if (pactBack || items.some((id) => id.startsWith('box:'))) fields.resources = resources;

  return { fields, items };
}
