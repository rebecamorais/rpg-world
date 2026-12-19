import { z } from 'zod';

export const ITEM_CATEGORIES = [
  'weapon',
  'armor',
  'shield',
  'gear',
  'tool',
  'kit',
  'ammunition',
  'focus',
  'instrument',
  'mount',
  'vehicle',
  'food',
  'trade-good',
  'other',
] as const;

export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

/** Rarity of a magic item, from the SRD's rarity line ("Potion, very rare"). */
const ITEM_RARITIES = ['common', 'uncommon', 'rare', 'very-rare', 'legendary', 'artifact'] as const;

/** How a poison is delivered (the SRD's four poison types). */
const POISON_TYPES = ['contact', 'ingested', 'inhaled', 'injury'] as const;

/** The kinds of mundane item a generic magic variant ("+1 Weapon", "Flame Tongue") is made from. */
const VARIANT_BASES = ['weapon', 'armor', 'shield', 'ammunition'] as const;

const ITEM_ID = z.string().regex(/^[a-z0-9-]+$/);
const ITEM_IDS = z.array(ITEM_ID).min(1);

/**
 * What a generic magic variant accepts as its base item, as the SRD writes it ("Weapon (any
 * sword)"): any item of the kind, only the listed ones, or any but the listed ones. Ids of items in
 * the same source's items.json.
 */
const appliesToSchema = z.union([
  z.object({ kind: z.enum(VARIANT_BASES), only: ITEM_IDS }).strict(),
  z.object({ kind: z.enum(VARIANT_BASES), except: ITEM_IDS.optional() }).strict(),
]);

/** A die roll, e.g. `1d6 + 1` or `1d20`. */
const DICE = /^\d+d\d+( \+ \d+)?$/;

/** Rules data of an item, the same in every language. */
export const itemDataSchema = z.object({
  /** Unique within its source, e.g. `plate-armor`. */
  id: z.string().regex(/^[a-z0-9-]+$/),
  category: z.enum(ITEM_CATEGORIES),
  /** Price in copper pieces (a few bulk items cost a fraction, e.g. 0.1 per ball bearing). */
  value: z.number().min(0).optional(),
  /** Weight in pounds. */
  weight: z.number().min(0).optional(),
  /** Strength needed to wear it without a speed penalty. */
  strength: z.number().int().min(1).optional(),
  stealthDisadvantage: z.literal(true).optional(),
  ac: z.number().int().min(0).optional(),
  damage: z.object({ dice: z.string().min(1), type: z.string().min(1) }).optional(),
  /** Damage dice when wielded with two hands. */
  versatile: z.string().min(1).optional(),
  /** Weapon property codes, e.g. `V` (versatile). */
  properties: z.array(z.string().min(1)).optional(),
  /** Normal/long range in feet, e.g. `80/320`. */
  range: z.string().min(1).optional(),
  /** SRD 5.2 weapons: id of the mastery property, in `weapon-masteries.json`, e.g. `sap`. */
  mastery: z
    .string()
    .regex(/^[a-z0-9-]+$/)
    .optional(),
  /** Magic items only: a mundane item has no rarity. */
  rarity: z.enum(ITEM_RARITIES).optional(),
  /**
   * Magic items that require attunement. Who can attune ("by a cleric"), when the SRD says, is text:
   * `attunementBy` in the item's texts.
   */
  attunement: z.literal(true).optional(),
  /**
   * Magic weapons and ammunition: the bonus to the attack and damage rolls made with it, always on
   * (a bonus against one kind of creature is only in the text).
   */
  weaponBonus: z.number().int().min(1).max(3).optional(),
  /** Magic items with charges: how many the item has. */
  charges: z.number().int().min(1).optional(),
  /**
   * How the charges come back, when they do: always at dawn in the SRD, by a die roll (`1d6 + 1`)
   * or a fixed number.
   */
  recharge: z
    .object({
      at: z.literal('dawn'),
      amount: z.union([z.string().regex(DICE), z.number().int().min(1)]).optional(),
    })
    .optional(),
  /**
   * Generic magic variants only: the item is made from a mundane one, which gives the damage, the
   * properties or the AC (plan 2026-12-04-itens-magicos, decisions 10 and 11).
   */
  appliesTo: appliesToSchema.optional(),
  /** Poisons only. */
  poisonType: z.enum(POISON_TYPES).optional(),
});

/** English texts of an item. */
export const itemTextSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(1).optional(),
  /** Who can attune to the item, as the SRD writes it, e.g. `by a druid`. */
  attunementBy: z.string().min(1).optional(),
});

/** Texts of an item in a translated language: a field may be missing or "" (see spells). */
export const itemTranslationSchema = z
  .object({ name: z.string(), description: z.string(), attunementBy: z.string() })
  .partial();

export type ItemData = z.infer<typeof itemDataSchema>;
export type ItemText = z.infer<typeof itemTextSchema>;
export type ItemTranslation = z.infer<typeof itemTranslationSchema>;
