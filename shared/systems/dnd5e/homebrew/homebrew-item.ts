import { z } from 'zod';

import { WEAPON_KINDS, type WeaponKind } from '../actions/weapon-bases';
import { DAMAGE_TYPES } from '../content/creature.schema';
import { EDITIONS } from '../content/editions';
import { homebrewKey, parseHomebrewKey } from './homebrew-key';

/*
 * A homebrew item of D&D 5e: what the person fills in, validated the same way on the server and in
 * the form. Data only: no formulas, no scripts. The damage is a die (or a fixed number), the
 * properties are the SRD's own codes, so the Battle builds the actions as for an SRD weapon.
 */

export const homebrewItemKey = (id: string) => homebrewKey('item', id);

/** The entry id of a homebrew item key, or null for any other key. */
export const parseHomebrewItemKey = (key: string): string | null => parseHomebrewKey('item', key);

export const HOMEBREW_ITEM_NAME_MAX = 80;
export const HOMEBREW_ITEM_DESCRIPTION_MAX = 2000;

/** What a homebrew item can be, for now. Armor waits for the AC on the sheet (FICHA-12). */
export const HOMEBREW_ITEM_CATEGORIES = ['weapon', 'gear'] as const;

/**
 * The SRD's weapon property codes the app knows: finesse, light, heavy, thrown, versatile, reach,
 * two-handed, ammunition, loading, special.
 */
export const WEAPON_PROPERTIES = ['F', 'L', 'H', 'T', 'V', 'R', '2H', 'A', 'LD', 'S'] as const;

type WeaponProperty = (typeof WEAPON_PROPERTIES)[number];

/**
 * Properties that contradict each other, or that the sheet would silently ignore together: the
 * Battle treats a weapon with Ammunition as ranged only, so Thrown, Versatile and Reach never
 * count on it. Every weapon of both SRDs passes (a test checks). Checked when someone saves, never
 * when reading: a weapon saved before these rules keeps working.
 */
const PROPERTY_CONFLICTS = [
  { id: 'two-handed-versatile', codes: ['2H', 'V'] },
  { id: 'heavy-light', codes: ['H', 'L'] },
  { id: 'ammunition-thrown', codes: ['A', 'T'] },
  { id: 'ammunition-versatile', codes: ['A', 'V'] },
  { id: 'ammunition-reach', codes: ['A', 'R'] },
] as const satisfies readonly { id: string; codes: readonly WeaponProperty[] }[];

/** Loading limits the ammunition fired: without Ammunition it says nothing. */
const LOADING_ALONE = { id: 'loading-alone', codes: ['LD'] } as const;

/** What is wrong with a weapon's set of properties: which rule, and the codes that break it. */
export function weaponPropertyConflicts(properties: readonly string[]) {
  const has = (code: string) => properties.includes(code);
  return [
    ...PROPERTY_CONFLICTS.filter(({ codes }) => codes.every(has)),
    ...(has('LD') && !has('A') ? [LOADING_ALONE] : []),
  ];
}

/**
 * Properties that only one kind of weapon has. Versatile is "to make a melee attack" and Reach adds
 * to the reach of melee attacks, which a ranged weapon doesn't make; Ammunition is for a ranged
 * attack, and in melee the weapon is an improvised one (SRD 5.1, pp. 64-65; 5.2.1, pp. 89-90).
 */
const KIND_CONFLICTS = [
  { id: 'ranged-versatile', kind: 'ranged', codes: ['V'] },
  { id: 'ranged-reach', kind: 'ranged', codes: ['R'] },
  { id: 'melee-ammunition', kind: 'melee', codes: ['A'] },
] as const satisfies readonly { id: string; kind: WeaponKind; codes: readonly WeaponProperty[] }[];

/**
 * A weapon makes a ranged attack by its Ammunition or by being Thrown, and its range comes with
 * either (SRD 5.1, p. 65; 5.2.1, p. 90): a ranged weapon has one of them.
 */
const RANGED_ALONE = { id: 'ranged-alone', kind: 'ranged', codes: [] } as const;

/**
 * What is wrong with a weapon's properties for the kind saved with it. Only when it has one: this
 * version's form never sends it, but a weapon saved by the version that asks for it (#419) keeps
 * it when edited here, and must stay one that version would save. Without it, nothing: the
 * properties rules above already cover what the kind assumed from them allows.
 */
function weaponKindConflicts(weapon: { properties: readonly string[]; weaponKind?: WeaponKind }) {
  const { weaponKind: kind } = weapon;
  if (!kind) return [];
  const has = (code: string) => weapon.properties.includes(code);
  return [
    ...KIND_CONFLICTS.filter((rule) => rule.kind === kind && rule.codes.every(has)),
    ...(kind === 'ranged' && !has('A') && !has('T') ? [RANGED_ALONE] : []),
  ];
}

export const WEAPON_CATEGORIES = ['simple', 'martial'] as const;

/** `1d8`, `2d6`, up to 99 dice of a real die, or a fixed number (the blowgun's `1`). */
const DICE = /^(?:[1-9]\d?d(?:4|6|8|10|12|20)|[1-9]\d?)$/;
const dice = z.string().regex(DICE);
/** Normal and long range in feet, `80/320`. */
const RANGE = /^(\d{1,4})\/(\d{1,4})$/;

const weaponSchema = z
  .object({
    weaponCategory: z.enum(WEAPON_CATEGORIES),
    /**
     * Saved by the version that asks for it (#419); missing in every other weapon, and in what this
     * version's form sends. Kept, never filled in here: see `assumedWeaponKind`.
     */
    weaponKind: z.enum(WEAPON_KINDS).optional(),
    damage: z.object({ dice, type: z.enum(DAMAGE_TYPES) }).strict(),
    versatile: dice.optional(),
    properties: z
      .array(z.enum(WEAPON_PROPERTIES))
      .max(WEAPON_PROPERTIES.length)
      .refine((codes) => new Set(codes).size === codes.length, 'duplicate'),
    range: z.string().regex(RANGE).optional(),
  })
  .strict()
  .superRefine((weapon, ctx) => {
    const has = (code: string) => (weapon.properties as string[]).includes(code);
    if (has('V') !== Boolean(weapon.versatile)) {
      ctx.addIssue({ code: 'custom', path: ['versatile'], message: 'versatile' });
    }
    const needsRange = has('A') || has('T');
    if (needsRange && !weapon.range) {
      ctx.addIssue({ code: 'custom', path: ['range'], message: 'range-required' });
    }
    // A range only means something with Ammunition or Thrown: kept, it would be silently unused
    if (!needsRange && weapon.range) {
      ctx.addIssue({ code: 'custom', path: ['range'], message: 'range-unused' });
    }
    const range = weapon.range ? RANGE.exec(weapon.range) : null;
    if (range && Number(range[1]) > Number(range[2])) {
      ctx.addIssue({ code: 'custom', path: ['range'], message: 'range-order' });
    }
  });

/**
 * An item as it may already be saved. Looser than what can be saved now (`homebrewItemInputSchema`):
 * a rule added later must not turn a weapon someone is using into damaged data.
 */
export const homebrewItemStoredSchema = z
  .object({
    name: z.string().trim().min(1).max(HOMEBREW_ITEM_NAME_MAX),
    edition: z.enum(EDITIONS),
    category: z.enum(HOMEBREW_ITEM_CATEGORIES),
    description: z.string().trim().max(HOMEBREW_ITEM_DESCRIPTION_MAX).optional(),
    /** Pounds. */
    weight: z.number().min(0).max(10_000).optional(),
    weapon: weaponSchema.optional(),
  })
  .strict()
  .superRefine((item, ctx) => {
    if ((item.category === 'weapon') !== Boolean(item.weapon)) {
      ctx.addIssue({ code: 'custom', path: ['weapon'], message: 'weapon' });
    }
  });

export type HomebrewItemInput = z.infer<typeof homebrewItemStoredSchema>;

/** What the form and the routes accept. */
export const homebrewItemInputSchema = homebrewItemStoredSchema.superRefine(({ weapon }, ctx) => {
  if (!weapon) return;
  for (const { id } of [
    ...weaponPropertyConflicts(weapon.properties),
    ...weaponKindConflicts(weapon),
  ]) {
    ctx.addIssue({ code: 'custom', path: ['weapon', 'properties'], message: id });
  }
  if (weapon.range && Number(RANGE.exec(weapon.range)?.[1]) === 0) {
    ctx.addIssue({ code: 'custom', path: ['weapon', 'range'], message: 'range-zero' });
  }
});

/**
 * What can still be read of saved data that fails the schema (a write that skipped the app): each
 * field that is valid by itself, the rest left out. Never thrown away in silence: the entry is
 * marked `invalid`, nothing rolls from it, and the form opens with what is here.
 */
export function salvageHomebrewItem(raw: Record<string, unknown>): Partial<
  Omit<HomebrewItemInput, 'weapon'>
> & {
  weapon?: Partial<NonNullable<HomebrewItemInput['weapon']>>;
} {
  const { weapon: _, ...shape } = homebrewItemStoredSchema.shape;
  const item = validFields(shape, raw) as Partial<Omit<HomebrewItemInput, 'weapon'>>;
  if (item.category === 'gear' || !isRecord(raw.weapon)) return item;
  const { properties, damage } = raw.weapon;
  return {
    ...item,
    // A weapon part with a category that can't be read: as gear, saving the form would drop it
    category: 'weapon',
    weapon: {
      ...(validFields(weaponSchema.shape, raw.weapon) as Partial<
        NonNullable<HomebrewItemInput['weapon']>
      >),
      // Dice that can be read aren't lost to a type that can't: the type gets the form's default
      ...(isRecord(damage) &&
        dice.safeParse(damage.dice).success && {
          damage: {
            dice: dice.parse(damage.dice),
            type: DAMAGE_TYPES.find((type) => type === damage.type) ?? 'slashing',
          },
        }),
      // One unknown code doesn't cost the others
      ...(Array.isArray(properties) && {
        properties: WEAPON_PROPERTIES.filter((code) => properties.includes(code)),
      }),
    },
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function validFields(shape: Record<string, z.ZodType>, raw: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(shape).flatMap(([key, schema]) => {
      const parsed = schema.safeParse(raw[key]);
      return parsed.success && parsed.data !== undefined ? [[key, parsed.data]] : [];
    }),
  );
}
