import type { Edition } from '../content/editions';
import { attackAbility } from '../dice/attack-rules';
import type { AttributeKey } from '../types';
import { type ActionForm, generatedActionId } from './action-ids';
import { WEAPONS, type WeaponKind, weaponKindOf } from './weapon-bases';

/*
 * The default actions of an equipped weapon (rolls design, section 6): computed when needed, never
 * saved, so corrections to the SRD reach them on their own.
 */

/** What the generation reads from a catalog item. */
export interface WeaponItem {
  /** The full content key, `dnd5e:<source>:item:<id>`. */
  key: string;
  id: string;
  damage: { dice: string; type: string } | null;
  versatile: string | null;
  properties: string[];
  /** 2024 only. */
  mastery?: string | null;
  /**
   * A homebrew weapon's own category: it isn't in the SRD table (`WEAPONS`), so this says which
   * proficiency covers it. Ignored for an SRD weapon, which the table already knows.
   */
  weaponCategory?: 'simple' | 'martial' | null;
  /**
   * Whether a homebrew weapon is melee or ranged, when its author said so. Read through
   * `weaponKindOf`, which knows the SRD weapons and the ones saved without it.
   */
  weaponKind?: WeaponKind | null;
  /** A magic weapon's bonus to its attack and damage rolls. */
  weaponBonus?: number;
  /** The weapon's magic, its bonus included, only works for someone attuned to it. */
  attunement?: true;
  /** Homebrew whose saved data is damaged: it shows what could be read, and nothing rolls from it. */
  homebrew?: { invalid?: true };
}

type AttackAbility = 'auto' | 'STR' | 'DEX';

export interface ActionAttack {
  v: 1;
  formula: string;
  /** Generated actions only: `auto` is finesse, the higher of STR and DEX when rolled. */
  ability?: AttackAbility;
}

export interface ActionDamage {
  v: 1;
  formula: string;
  type: string;
  /** The versatile weapon held in two hands. */
  versatile?: boolean;
}

export interface GeneratedAction {
  id: string;
  itemRef: string;
  form: ActionForm;
  /** Whether the sheet is proficient with the weapon: only then the attack adds `PROF`. */
  proficient: boolean;
  attack: ActionAttack & { ability: AttackAbility };
  damage: ActionDamage[];
  /** The item's property codes, shown as reminders where they don't change the formula. */
  properties: string[];
  mastery?: string;
  /** The weapon's bonus left out of the formulas: it needs attunement, which no sheet tracks. */
  attunementBonus?: number;
}

const isMartialWith = (properties: readonly string[], wanted: readonly string[]) =>
  wanted.some((code) => properties.includes(code));

/**
 * Whether the active weapon proficiencies (`effectiveProficiencies`, by id) cover this weapon: its
 * category, its own id or its base's, or the martial weapons with a property (the 2024 Monk's
 * Light, the Rogue's Finesse or Light). A weapon outside the table is proficient only by its own
 * category (a homebrew weapon's `weaponCategory`); without one, never.
 */
export function isProficientWith(
  itemId: string,
  properties: readonly string[],
  weaponProficiencies: readonly string[],
  ownCategory?: 'simple' | 'martial' | null,
): boolean {
  const entry: { category: string; base?: string } | undefined =
    WEAPONS[itemId] ?? (ownCategory ? { category: ownCategory } : undefined);
  if (!entry) return false;
  const has = (id: string) => weaponProficiencies.includes(id);
  if (has(entry.category) || has(itemId) || (entry.base && has(entry.base))) return true;
  // The only weapon whose text names a second one: longswords or shortswords, in both editions
  if (itemId === 'sun-blade' && isProficientWith('shortsword', ['F', 'L'], weaponProficiencies)) {
    return true;
  }
  if (entry.category !== 'martial') return false;
  return (
    (has('martial-light') && isMartialWith(properties, ['L'])) ||
    (has('martial-finesse-light') && isMartialWith(properties, ['F', 'L']))
  );
}

/**
 * Whether the Monk's Martial Arts covers this melee weapon. 2014 (SRD 5.1): shortswords and
 * simple melee weapons without Two-Handed or Heavy. 2024 (SRD 5.2.1): simple melee weapons and
 * martial melee weapons with Light. A weapon outside the table goes by its own category.
 */
function isMonkWeapon(item: WeaponItem, edition: Edition): boolean {
  const entry: { category: string; base?: string } | undefined =
    WEAPONS[item.id] ?? (item.weaponCategory ? { category: item.weaponCategory } : undefined);
  if (!entry || weaponForms(item).includes('ranged')) return false;
  const has = (code: string) => item.properties.includes(code);
  if (edition === '2024') return entry.category === 'simple' || has('L');
  if ((entry.base ?? item.id) === 'shortsword') return true;
  return entry.category === 'simple' && !has('2H') && !has('H');
}

/**
 * The ways a weapon attacks. A ranged one only at a distance, also when it is thrown (the dart): used
 * in melee it is an improvised weapon (SRD 5.1, p. 65; 5.2.1, p. 90). A melee one in melee, and
 * thrown with `T`.
 */
export function weaponForms(item: WeaponItem): ActionForm[] {
  if (weaponKindOf(item) === 'ranged') return ['ranged'];
  return item.properties.includes('T') ? ['melee', 'thrown'] : ['melee'];
}

/**
 * One action per way of using the weapon (melee, ranged, thrown), each with the default attack
 * (`1d20 + [PROF] + <ability>`) and damage (`<item dice> + <ability>`, the versatile dice as a
 * second line of the melee one). A magic weapon's bonus is added to both, unless it needs
 * attunement: the sheet doesn't track it, so the action says the number instead. An item without damage, or with damaged data, generates
 * nothing.
 */
export function generateActions(
  item: WeaponItem,
  {
    attributes,
    weaponProficiencies,
    martialArts = null,
  }: {
    attributes: Record<AttributeKey, number>;
    weaponProficiencies: readonly string[];
    /** The edition of the Monk's Martial Arts when the sheet's class is Monk; null otherwise. */
    martialArts?: Edition | null;
  },
): GeneratedAction[] {
  if (!item.damage || item.homebrew?.invalid) return [];
  const { damage } = item;
  const proficient = isProficientWith(
    item.id,
    item.properties,
    weaponProficiencies,
    item.weaponCategory,
  );
  // A monk weapon picks the higher of STR and DEX, like finesse (Martial Arts)
  const finesse =
    item.properties.includes('F') || (martialArts !== null && isMonkWeapon(item, martialArts));
  const properties = finesse ? ['F'] : item.properties;
  const bonus = item.weaponBonus && !item.attunement ? ` + ${item.weaponBonus}` : '';

  return weaponForms(item).map((form) => {
    const ability = attackAbility({ properties, form, attributes });
    const lines: ActionDamage[] = [
      { v: 1, formula: `${damage.dice} + ${ability}${bonus}`, type: damage.type },
    ];
    if (form === 'melee' && item.versatile && item.properties.includes('V')) {
      lines.push({
        v: 1,
        formula: `${item.versatile} + ${ability}${bonus}`,
        type: damage.type,
        versatile: true,
      });
    }
    return {
      id: generatedActionId(item.key, form),
      itemRef: item.key,
      form,
      proficient,
      attack: {
        v: 1,
        formula: `1d20 + ${proficient ? 'PROF + ' : ''}${ability}${bonus}`,
        ability: finesse ? 'auto' : ability,
      },
      damage: lines,
      properties: item.properties,
      ...(item.mastery && { mastery: item.mastery }),
      ...(item.weaponBonus && item.attunement && { attunementBonus: item.weaponBonus }),
    };
  });
}
