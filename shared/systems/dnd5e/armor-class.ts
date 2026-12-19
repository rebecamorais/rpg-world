import type { ArmorId } from './armor-bases';
import { getModifier } from './calculations';
import type { Edition } from './content/editions';

/*
 * The AC the equipped items give (FICHA-12, docs/plans/2026-12-14-armadura-homebrew-preparo.md): one
 * sum for the SRD's armor and the homebrew's. Pure: `sheet-armor-class.ts` reads the sheet
 * and calls it, on the screen and on the server alike.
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
  /**
   * A bonus on top of `ac` while it is worn or held. With `attunement` it is only had attuned, which
   * the sheet doesn't keep: named, never added.
   */
  acBonus?: { value: number; attunement?: true };
  /** A generic magic armor: `chosen` is the armor it is made of, when someone said which. */
  armorBase?: { chosen?: string };
  /** Only the part that matters here: a homebrew item whose saved data is damaged. */
  homebrew?: { invalid?: true };
}

/**
 * The ways a class gives to calculate the AC with no armor on, instead of 10 + Dexterity.
 * - Barbarian's Unarmored Defense: 10 + DEX + CON, a shield allowed (5.1 p. 8, 5.2.1 p. 29).
 * - Monk's: 10 + DEX + WIS, only without a shield (5.1 p. 26, 5.2.1 p. 50).
 * - Draconic Resilience: 13 + DEX in 2014 (5.1 p. 45), 10 + DEX + CHA in 2024 (5.2.1 p. 69).
 */
const UNARMORED_FORMULAS = {
  barbarian: { base: 10, ability: 'CON', shield: true },
  monk: { base: 10, ability: 'WIS', shield: false },
  'draconic-2014': { base: 13, ability: null, shield: true },
  'draconic-2024': { base: 10, ability: 'CHA', shield: true },
} as const;

export type UnarmoredFormula = keyof typeof UNARMORED_FORMULAS;

/** The abilities an AC may read. */
export const ARMOR_CLASS_ABILITIES = ['DEX', 'CON', 'WIS', 'CHA'] as const;
type ArmorClassAbility = (typeof ARMOR_CLASS_ABILITIES)[number];

export interface ArmorClassRequest {
  equipped: readonly ArmorItem[];
  attributes: Record<ArmorClassAbility, number>;
  /** A sheet that never chose one follows 2014, as its rolls do. */
  edition: Edition | undefined;
  /** Trained (2024) or proficient (2014) with shields. */
  shieldTraining: boolean;
  /** The formulas the character has; what they wear decides whether one applies. */
  formulas: readonly UnarmoredFormula[];
}

export type ArmorClassPart =
  | { source: 'unarmored'; value: 10 }
  | { source: 'formula'; formula: UnarmoredFormula; value: number }
  | { source: 'ability'; ability: ArmorClassAbility; value: number }
  | { source: 'armor' | 'shield' | 'magic'; ref: string; value: number }
  | {
      source: 'dexterity';
      value: number;
      /** The armor's limit, when it cut the modifier. */
      max?: number;
    };

/**
 * What these items and features may add and the sum leaves out, so the screen can say so instead of
 * hiding it. Not a complete list: what the sheet can't equip or doesn't know (Ring of Protection,
 * Mage Armor, the Defense fighting style, the Defender's bonus, split each turn) has no entry.
 */
export type ArmorClassGap =
  /** A magic bonus that needs attunement (Dragon Scale Mail, the Staff of Power). */
  | { code: 'magic-attunement'; ref: string; value: number }
  /** Another formula the character has, which gives less than the one in use. */
  | { code: 'lower-formula'; formula: UnarmoredFormula; total: number }
  /** The Monk's formula, lost while a shield is in hand (even one that adds nothing). */
  | { code: 'formula-without-shield'; formula: UnarmoredFormula }
  /** 2024: a shield only adds its AC to whoever is trained with it. */
  | { code: 'shield-untrained'; ref: string };

export type SuggestedArmorClass =
  | { known: true; total: number; parts: ArmorClassPart[]; notCounted: ArmorClassGap[] }
  | {
      known: false;
      /**
       * `choose-base`: a generic magic armor ("Armor, +1") nobody said the armor of yet.
       * `unknown-armor`: any other armor that doesn't say its AC or its type.
       * `damaged-item`: homebrew with damaged data. What can still be read of it may be wrong, and
       * the AC without it would be a number the character doesn't have.
       */
      reason:
        'several-armors' | 'several-shields' | 'choose-base' | 'unknown-armor' | 'damaged-item';
      refs: string[];
    };

const DEXTERITY_LIMIT: Record<Exclude<ArmorId, 'shield'>, number> = {
  light: Infinity,
  medium: 2,
  heavy: 0,
};
const unknown = (
  reason: Extract<SuggestedArmorClass, { known: false }>['reason'],
  items: readonly ArmorItem[],
): SuggestedArmorClass => ({ known: false, reason, refs: items.map(({ ref }) => ref) });

const sum = (parts: readonly ArmorClassPart[]) =>
  parts.reduce((total, { value }) => total + value, 0);

function formulaParts(
  formula: UnarmoredFormula,
  attributes: ArmorClassRequest['attributes'],
): ArmorClassPart[] {
  const { base, ability } = UNARMORED_FORMULAS[formula];
  return [
    { source: 'formula', formula, value: base },
    { source: 'dexterity', value: getModifier(attributes.DEX) },
    ...(ability
      ? [{ source: 'ability' as const, ability, value: getModifier(attributes[ability]) }]
      : []),
  ];
}

/**
 * The AC of what is equipped. The formulas never add up: "If a rule gives you another base AC
 * calculation, you choose which calculation to use; you can't use more than one" (5.2.1 p. 177; the
 * features of 5.1 each say what the AC equals). The best one is picked, and the others are named.
 */
export function suggestArmorClass({
  equipped,
  attributes,
  edition,
  shieldTraining,
  formulas,
}: ArmorClassRequest): SuggestedArmorClass {
  const armors = equipped.filter(({ category }) => category === 'armor');
  const shields = equipped.filter(({ category }) => category === 'shield');
  if (armors.length > 1) return unknown('several-armors', armors);
  if (shields.length > 1) return unknown('several-shields', shields);
  const damaged = [...armors, ...shields].filter(({ homebrew }) => homebrew?.invalid);
  if (damaged.length > 0) return unknown('damaged-item', damaged);
  // A shield whose bonus isn't known is never counted as a common one: the catalog gives the
  // SRD's magic shields their book's Shield number, so only data that says nothing gets here
  const unnumbered = shields.filter(({ ac }) => ac === null);
  if (unnumbered.length > 0) return unknown('unknown-armor', unnumbered);

  const notCounted: ArmorClassGap[] = [];
  const noteMagic = ({ ref, acBonus }: ArmorItem) => {
    if (acBonus?.attunement) {
      notCounted.push({ code: 'magic-attunement', ref, value: acBonus.value });
    }
  };

  const magicParts = ({ ref, acBonus }: ArmorItem): ArmorClassPart[] =>
    acBonus && !acBonus.attunement ? [{ source: 'magic', ref, value: acBonus.value }] : [];

  const [armor] = armors;
  const [shield] = shields;
  const shieldCounts = shield !== undefined && (edition !== '2024' || shieldTraining);
  const shieldParts: ArmorClassPart[] = shieldCounts
    ? [{ source: 'shield', ref: shield.ref, value: shield.ac! }, ...magicParts(shield)]
    : [];

  const modifier = getModifier(attributes.DEX);
  let base: ArmorClassPart[];
  if (armor) {
    const { ac, armorType } = armor;
    if (ac === null || !armorType || armorType === 'shield') {
      return unknown(
        armor.armorBase && !armor.armorBase.chosen ? 'choose-base' : 'unknown-armor',
        armors,
      );
    }
    const max = DEXTERITY_LIMIT[armorType];
    base = [{ source: 'armor', ref: armor.ref, value: ac }];
    // Heavy armor ignores the modifier, a negative one too ("doesn't let you add... but doesn't
    // penalize you either"); the medium limit only cuts a high one
    if (armorType !== 'heavy') {
      base.push({
        source: 'dexterity',
        value: Math.min(modifier, max),
        ...(modifier > max && { max }),
      });
    }
    base.push(...magicParts(armor));
    noteMagic(armor);
  } else {
    const plain: ArmorClassPart[] = [
      { source: 'unarmored', value: 10 },
      { source: 'dexterity', value: modifier },
    ];
    const allowed = formulas.filter((formula) => !shield || UNARMORED_FORMULAS[formula].shield);
    const others = allowed.map((formula) => ({
      formula,
      parts: formulaParts(formula, attributes),
    }));
    // On a tie the class's own, which is the one the person expects to see
    base = others.reduce((best, { parts }) => (sum(parts) >= sum(best) ? parts : best), plain);
    for (const { formula, parts } of others) {
      if (parts !== base)
        notCounted.push({
          code: 'lower-formula',
          formula,
          total: sum(parts) + sum(shieldParts),
        });
    }
    for (const formula of formulas) {
      if (!allowed.includes(formula)) notCounted.push({ code: 'formula-without-shield', formula });
    }
  }

  if (shield && !shieldCounts) notCounted.push({ code: 'shield-untrained', ref: shield.ref });
  else if (shield) noteMagic(shield);
  equipped.filter(({ category }) => category === 'weapon').forEach(noteMagic);

  const parts = [...base, ...shieldParts];
  return { known: true, total: sum(parts), parts, notCounted };
}
