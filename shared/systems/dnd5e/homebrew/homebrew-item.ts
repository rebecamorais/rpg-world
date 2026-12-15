import { z } from 'zod';

import { DAMAGE_TYPES } from '../content/creature.schema';
import { EDITIONS } from '../content/editions';

/*
 * A homebrew item of D&D 5e: what the person fills in, validated the same way on the server and in
 * the form. Data only: no formulas, no scripts. The damage is a die (or a fixed number), the
 * properties are the SRD's own codes, so the Battle builds the actions as for an SRD weapon.
 */

/** The `source` part of a homebrew content key: `dnd5e:homebrew:item:<uuid>`. */
const HOMEBREW_SOURCE = 'homebrew';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const HOMEBREW_ITEM_KEY = /^dnd5e:homebrew:item:([0-9a-f-]{36})$/;

export const homebrewItemKey = (id: string) => `dnd5e:${HOMEBREW_SOURCE}:item:${id}`;

/** The entry id of a homebrew item key, or null for any other key. */
export function parseHomebrewItemKey(key: string): string | null {
  const id = HOMEBREW_ITEM_KEY.exec(key)?.[1];
  return id && UUID.test(id) ? id : null;
}

export const HOMEBREW_ITEM_NAME_MAX = 80;
export const HOMEBREW_ITEM_DESCRIPTION_MAX = 2000;

/** What a homebrew item can be, for now. Armor waits for the AC on the sheet (FICHA-12). */
export const HOMEBREW_ITEM_CATEGORIES = ['weapon', 'gear'] as const;

/**
 * The SRD's weapon property codes the app knows: finesse, light, heavy, thrown, versatile, reach,
 * two-handed, ammunition, loading, special.
 */
export const WEAPON_PROPERTIES = ['F', 'L', 'H', 'T', 'V', 'R', '2H', 'A', 'LD', 'S'] as const;

export const WEAPON_CATEGORIES = ['simple', 'martial'] as const;

/** `1d8`, `2d6`, up to 99 dice of a real die, or a fixed number (the blowgun's `1`). */
const DICE = /^(?:[1-9]\d?d(?:4|6|8|10|12|20)|[1-9]\d?)$/;
const dice = z.string().regex(DICE);
/** Normal and long range in feet, `80/320`. */
const RANGE = /^(\d{1,4})\/(\d{1,4})$/;

const weaponSchema = z
  .object({
    weaponCategory: z.enum(WEAPON_CATEGORIES),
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

export const homebrewItemInputSchema = z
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

export type HomebrewItemInput = z.infer<typeof homebrewItemInputSchema>;
