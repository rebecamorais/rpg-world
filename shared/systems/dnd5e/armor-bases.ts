import { ARMOR_IDS } from './proficiencies';

/*
 * What the items don't say about the SRD armor: light, medium or heavy, and the bonus a magic one
 * adds. Checked on 2026-12-16 against the Armor table of the SRD 5.1 (pp. 63-64) and the SRD 5.2.1
 * (p. 92), and the text of each magic item. The same ids in both books. A test fails when an armor
 * with an AC in either book is missing here.
 */

/** Light, medium, heavy or a shield: the same words as the armor proficiencies. */
export type ArmorId = (typeof ARMOR_IDS)[number];
type WornType = Exclude<ArmorId, 'shield'>;

const DRAGONS = [
  'black',
  'blue',
  'brass',
  'bronze',
  'copper',
  'gold',
  'green',
  'red',
  'silver',
  'white',
] as const;

const ARMORS: Readonly<Record<string, WornType>> = {
  'padded-armor': 'light',
  'leather-armor': 'light',
  'studded-leather-armor': 'light',
  'hide-armor': 'medium',
  'chain-shirt': 'medium',
  'scale-mail': 'medium',
  breastplate: 'medium',
  'half-plate-armor': 'medium',
  'ring-mail': 'heavy',
  'chain-mail': 'heavy',
  'splint-armor': 'heavy',
  'plate-armor': 'heavy',
  // Magic armor made from one armor only. Where the 5.2 lets the player pick the base (Dwarven
  // Plate: half plate or plate), its item has no AC and this table isn't asked
  'glamoured-studded-leather': 'light',
  'elven-chain': 'medium',
  ...Object.fromEntries(
    DRAGONS.map((dragon) => [`${dragon}-dragon-scale-mail`, 'medium' as const]),
  ),
  'armor-of-invulnerability': 'heavy',
  'armor-of-vulnerability-bludgeoning': 'heavy',
  'armor-of-vulnerability-piercing': 'heavy',
  'armor-of-vulnerability-slashing': 'heavy',
  'demon-armor': 'heavy',
  'dwarven-plate': 'heavy',
  'plate-armor-of-etherealness': 'heavy',
};

/**
 * The type of an armor or shield of the books, or null when it can't be told: not an armor, or one
 * whose base the item leaves open ("Armor, +1", any armor of resistance), which has no AC either.
 */
export function armorTypeOf(item: {
  id: string;
  category: string;
  ac?: number | null;
}): ArmorId | null {
  if (item.category === 'shield') return 'shield';
  if (item.category !== 'armor' || item.ac == null) return null;
  return Object.hasOwn(ARMORS, item.id) ? ARMORS[item.id] : null;
}

/**
 * The AC bonus a magic armor, shield or weapon gives while it is worn or held, on top of the AC of
 * the armor it is made of (the books print the base's AC on the named ones: Dwarven Plate is 18,
 * and +2). Whether it also needs attunement is the item's own `attunement`. A bonus that comes and
 * goes isn't here: the Arrow-Catching Shield (ranged attacks only), the Defender (its wielder splits
 * the bonus each turn). A test checks each one against the item's text, in both books.
 */
export const MAGIC_ARMOR_BONUS: Readonly<Record<string, number>> = {
  '1-armor': 1,
  '2-armor': 2,
  '3-armor': 3,
  '1-shield': 1,
  '2-shield': 2,
  '3-shield': 3,
  'shield-of-the-cavalier': 2,
  'staff-of-power': 2,
  'demon-armor': 1,
  'dwarven-plate': 2,
  'elven-chain': 1,
  'glamoured-studded-leather': 1,
  ...Object.fromEntries(DRAGONS.map((dragon) => [`${dragon}-dragon-scale-mail`, 1])),
};

/**
 * An item's AC bonus, and whether the rules ask for attunement to have it. The sheet doesn't keep
 * attunement: one that asks for it is named, never added (`suggestArmorClass`).
 */
export function armorBonusOf(item: {
  id: string;
  attunement?: boolean;
}): { value: number; attunement?: true } | null {
  if (!Object.hasOwn(MAGIC_ARMOR_BONUS, item.id)) return null;
  return { value: MAGIC_ARMOR_BONUS[item.id], ...(item.attunement && { attunement: true }) };
}

interface BookItem {
  id: string;
  category: string;
  ac?: number;
  rarity?: string;
  appliesTo?: { kind: string; only?: readonly string[]; except?: readonly string[] };
}

/**
 * Whether the armor `base` can be what the generic magic armor `variant` is made of, by the
 * variant's `appliesTo` ("Armor (medium or heavy, but not hide)"): a common armor of the same book,
 * with an AC. Never by name. A shield variant has one base, the shield, and isn't asked.
 */
export function acceptsArmorBase(variant: BookItem, base: BookItem): boolean {
  const rule = variant.appliesTo;
  if (variant.category !== 'armor' || rule?.kind !== 'armor') return false;
  if (base.category !== 'armor' || base.rarity !== undefined || base.appliesTo || !base.ac) {
    return false;
  }
  if (rule.only) return rule.only.includes(base.id);
  return !rule.except?.includes(base.id);
}

/**
 * The magic armor whose version of an armor loses its Strength requirement and its Disadvantage on
 * Stealth: "If the armor normally imposes disadvantage on Dexterity (Stealth) checks or has a
 * Strength requirement, the mithral version of the armor doesn't" (5.1 p. 231, 5.2.1 p. 231).
 * Structured here, never read from the text (decision 19 of the magic items plan).
 */
export const LIGHTENS_BASE: readonly string[] = ['mithral-armor'];

/**
 * Armor anyone counts as trained with: the Elven Chain, "considered proficient with this armor even
 * if you lack proficiency with medium armor" (5.1 p. 220, 5.2.1 p. 220).
 */
export const ALWAYS_TRAINED_ARMOR: readonly string[] = ['elven-chain'];
