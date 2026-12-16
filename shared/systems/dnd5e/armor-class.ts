import { type ArmorId, MAGIC_ARMOR_BONUS } from './armor-bases';
import { getModifier } from './calculations';
import type { Edition } from './content/editions';

/*
 * The AC the equipped items give (FICHA-12, milestone A2 of docs/plans/2026-12-14-armadura-homebrew-
 * preparo.md): one sum for the SRD's armor and, later, the homebrew's. Pure, and nothing on screen
 * uses it yet: the AC of a sheet is still the number the person typed.
 *
 * SRD 5.1 pp. 62-64 and SRD 5.2.1 p. 92: light armor adds the whole Dexterity modifier, medium
 * at most 2, heavy none; a shield adds its own; one armor and one shield at a time.
 */

/**
 * An equipped item, as the rules read it. Anything that isn't an armor or a
 * shield only counts for the magic bonus it is known to give, which is named, never added.
 */
export interface ArmorItem {
  ref: string;
  id: string;
  category: string;
  /** The armor's base AC, or the shield's bonus. */
  ac: number | null;
  /** Absent when the item doesn't say which armor it is made from. */
  armorType?: ArmorId;
}

export interface ArmorClassRequest {
  equipped: readonly ArmorItem[];
  dexterity: number;
  /** A sheet that never chose one follows 2014, as its rolls do. */
  edition: Edition | undefined;
  /** Trained (2024) or proficient (2014) with shields. */
  shieldTraining: boolean;
  /** The class id of `classes.json`, when known: the Monk's formula doesn't allow a shield. */
  classId?: string;
  /** Ids of the class features the character has reached. */
  features: readonly string[];
}

type ArmorClassPart =
  | { source: 'unarmored'; value: 10 }
  | { source: 'armor' | 'shield'; ref: string; value: number }
  | {
      source: 'dexterity';
      value: number;
      /** The armor's limit, when it cut the modifier. */ max?: number;
    };

/**
 * What these items and features may add and the sum leaves out, so a screen can say so instead of
 * hiding it. Not a complete list: what the sheet can't equip or doesn't know (Ring of Protection,
 * Mage Armor, the Defense fighting style) and the Defender's bonus, split each turn, wait for A6.
 */
type ArmorClassGap =
  | { code: 'magic-bonus'; ref: string; value: number }
  /** Another way to calculate the AC with no armor on, which the app doesn't compute yet. */
  | { code: 'class-formula'; feature: string }
  /** 2024: a shield only adds its AC to whoever is trained with it. */
  | { code: 'shield-untrained'; ref: string };

export type SuggestedArmorClass =
  | { known: true; total: number; parts: ArmorClassPart[]; notCounted: ArmorClassGap[] }
  | {
      known: false;
      /** `unknown-armor`: an item that doesn't say its AC or its type ("Armor, +1"). */
      reason: 'several-armors' | 'several-shields' | 'unknown-armor';
      refs: string[];
    };

const DEXTERITY_LIMIT: Record<Exclude<ArmorId, 'shield'>, number> = {
  light: Infinity,
  medium: 2,
  heavy: 0,
};
/** A magic shield without its own number ("Shield, +1") is still a shield. */
const SHIELD_BONUS = 2;

/** Features that give another formula for the AC while wearing no armor (both books). */
const UNARMORED_FORMULAS: readonly string[] = [
  'unarmored-defense',
  // Draconic Resilience is part of the subclass's first feature in both books' data
  'draconic-bloodline',
  'draconic-sorcery',
];

const unknown = (
  reason: Extract<SuggestedArmorClass, { known: false }>['reason'],
  items: readonly ArmorItem[],
): SuggestedArmorClass => ({ known: false, reason, refs: items.map(({ ref }) => ref) });

export function suggestArmorClass({
  equipped,
  dexterity,
  edition,
  shieldTraining,
  classId,
  features,
}: ArmorClassRequest): SuggestedArmorClass {
  const armors = equipped.filter(({ category }) => category === 'armor');
  const shields = equipped.filter(({ category }) => category === 'shield');
  if (armors.length > 1) return unknown('several-armors', armors);
  if (shields.length > 1) return unknown('several-shields', shields);

  const parts: ArmorClassPart[] = [];
  const notCounted: ArmorClassGap[] = [];
  const noteMagic = ({ id, ref }: ArmorItem) => {
    if (Object.hasOwn(MAGIC_ARMOR_BONUS, id)) {
      notCounted.push({ code: 'magic-bonus', ref, value: MAGIC_ARMOR_BONUS[id] });
    }
  };

  const modifier = getModifier(dexterity);
  const [armor] = armors;
  if (armor) {
    const { ac, armorType } = armor;
    if (ac === null || !armorType || armorType === 'shield')
      return unknown('unknown-armor', armors);
    const max = DEXTERITY_LIMIT[armorType];
    parts.push({ source: 'armor', ref: armor.ref, value: ac });
    // Heavy armor ignores the modifier, a negative one too ("doesn't let you add... but doesn't
    // penalize you either"); the medium limit only cuts a high one
    if (armorType !== 'heavy') {
      parts.push({
        source: 'dexterity',
        value: Math.min(modifier, max),
        ...(modifier > max && { max }),
      });
    }
    noteMagic(armor);
  } else {
    parts.push({ source: 'unarmored', value: 10 }, { source: 'dexterity', value: modifier });
    // "While you are wearing no armor and not wielding a shield": the Barbarian's allows one
    const shieldRulesItOut = classId === 'monk' && shields.length > 0;
    for (const feature of UNARMORED_FORMULAS) {
      if (features.includes(feature) && !shieldRulesItOut)
        notCounted.push({ code: 'class-formula', feature });
    }
  }

  const [shield] = shields;
  if (shield && edition === '2024' && !shieldTraining) {
    notCounted.push({ code: 'shield-untrained', ref: shield.ref });
  } else if (shield) {
    parts.push({ source: 'shield', ref: shield.ref, value: shield.ac ?? SHIELD_BONUS });
    noteMagic(shield);
  }

  equipped.filter(({ category }) => category === 'weapon').forEach(noteMagic);

  const total = parts.reduce((sum, { value }) => sum + value, 0);
  return { known: true, total, parts, notCounted };
}
