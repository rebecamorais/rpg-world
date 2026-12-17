import { getModifier } from '../calculations';
import type { ClassFeature } from '../content/class.schema';
import type { AttributeKey } from '../types';

/*
 * Attack rules by the sheet (rolls design, section 4, "Ataque"). Who the critical range applies to
 * (weapon actions and Unarmed Strike, never the free formula) is the caller's decision (#364, #365).
 */

/**
 * The lowest natural d20 that is a critical hit: 20; 19 with the Champion from level 3 (Improved
 * Critical is the text of the `champion` feature in both SRDs); 18 with Superior Critical from
 * level 15. The lowest that applies wins. Both editions have the same levels and ranges.
 */
export function critThreshold({
  level,
  features,
}: {
  level: number;
  features: readonly Pick<ClassFeature, 'id' | 'level'>[];
}): number {
  const has = (id: string) => features.some((f) => f.id === id && f.level <= level);
  if (has('superior-critical')) return 18;
  if (has('champion')) return 19;
  return 20;
}

/**
 * The ability of a weapon attack. Finesse uses the higher of STR and DEX (STR on a tie, same
 * value), or the one chosen; a ranged weapon uses DEX, also one that is thrown (a thrown weapon uses
 * its melee ability only "if the weapon is a melee weapon": SRD 5.1, p. 65; 5.2.1, p. 90); anything
 * else, a thrown melee weapon included, uses STR. `form` says it: a ranged weapon's is `ranged`.
 */
export function attackAbility({
  properties,
  form,
  choice = 'auto',
  attributes,
}: {
  /** The item's property codes (`F` finesse, `T` thrown...). */
  properties: readonly string[];
  form: 'melee' | 'ranged' | 'thrown';
  choice?: 'auto' | 'STR' | 'DEX';
  attributes: Record<AttributeKey, number>;
}): 'STR' | 'DEX' {
  if (properties.includes('F')) {
    if (choice !== 'auto') return choice;
    return getModifier(attributes.DEX) > getModifier(attributes.STR) ? 'DEX' : 'STR';
  }
  return form === 'ranged' ? 'DEX' : 'STR';
}
