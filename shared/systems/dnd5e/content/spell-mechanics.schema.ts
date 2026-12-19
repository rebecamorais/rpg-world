import { z } from 'zod';

import { DiceError } from '@shared/dice/errors';
import { type Term, parse } from '@shared/dice/parse';

import { plus } from '../dice/spell-mechanics';
import type { AttributeKey } from '../types';
import { DAMAGE_TYPES } from './creature.schema';

/*
 * What a spell does in numbers when it is cast (R401, docs/plans/2026-12-14-dados-de-magia-
 * estruturados.md), the same block for the SRD files and for homebrew: the spell attack or the
 * save, the damage and healing lines, and how they grow with the slot or with the character.
 *
 * It never says the rest of the spell: targets, areas, conditions, durations and what else a failed
 * save does stay in the text. Damage or healing of the spell that does not fit the block is named in
 * `partial`, so nobody takes the block for all of it. A spell without the block has only its
 * text: nothing is read out of it at the table.
 */

export const SPELL_SAVE_ABILITIES = [
  'STR',
  'DEX',
  'CON',
  'INT',
  'WIS',
  'CHA',
] as const satisfies AttributeKey[];

/** `half`: half the damage; `none`: nothing happens; `other`: something the text says. */
export const SPELL_SAVE_SUCCESSES = ['half', 'none', 'other'] as const;

/** Damage and healing lines of one spell. */
export const MAX_SPELL_EFFECTS = 4;

/** Slots go up to level 9, so a 1st-level spell grows at most this many levels. */
const MAX_SLOT_STEPS = 8;

/**
 * Damage or healing the spell causes and the block doesn't have, by why; extra damage on later hits
 * counts (Enlarge). Nothing else does: temporary hit points (Polymorph, 2024), a lower hit point
 * maximum (Harm) and a penalty to other rolls (Bane, Ray of Enfeeblement) stay in the text unnamed,
 * like the conditions. No `partial` never means the text can be skipped.
 */
const SPELL_PARTIAL_REASONS = [
  /** Damage or healing after the cast that is not the same roll again (Acid Arrow's 2d4). */
  'later-effect',
  /** Another number in some cases only: a miss, a plant, stormy weather, a curse's option. */
  'conditional-effect',
  /** Healing worked out from the damage dealt (Vampiric Touch). */
  'derived-healing',
  /** A higher slot raises one line the caster picks (Flame Strike, 2014): the block doesn't grow. */
  'upcast-choice',
] as const;

/** The terms of a formula the engine rolls, only dice and numbers added up; null for any other. */
function addedTerms(text: string): Term[] | null {
  try {
    const { terms } = parse(text, { tags: [] });
    const rollsSomething = terms.some((term) => term.kind !== 'number' || term.value > 0);
    return rollsSomething && terms.every((term) => term.sign === 1) ? terms : null;
  } catch (error) {
    if (error instanceof DiceError) return null;
    throw error;
  }
}

/** Dice in the engine's closed grammar, or a plain number (Heal's 70). Never a tag or a minus. */
const formula = z.string().refine((text) => addedTerms(text) !== null, 'formula');

const slotLevels = z.union([z.literal(1), z.literal(2)]);

/**
 * A cantrip grows at levels 5, 11 and 17 in both SRDs: the character's, not the class's (SRD 5.2.1
 * p. 25 says so; the 5.1 cantrips say "when you reach 5th level").
 */
const byCharacter = <T extends z.ZodType>(value: T) =>
  z
    .object({
      by: z.literal('character'),
      /** The whole value from that level on, not what is added. */
      at: z.object({ '5': value, '11': value, '17': value }).strict(),
    })
    .strict();

const scaling = z.discriminatedUnion('by', [
  z
    .object({
      by: z.literal('slot'),
      /** One more `add` for every this many slot levels above the spell's (2: Spiritual Weapon, 2014). */
      every: slotLevels,
      add: formula,
    })
    .strict(),
  byCharacter(formula),
]);

const line = {
  /** The line at the spell's own level, or at character level 1 for a cantrip. */
  formula,
  /** Adds the spellcasting ability modifier, once. */
  addAbility: z.literal(true).optional(),
  scaling: scaling.optional(),
};

const effect = z
  .discriminatedUnion('kind', [
    z.object({ kind: z.literal('damage'), damageType: z.enum(DAMAGE_TYPES), ...line }).strict(),
    z.object({ kind: z.literal('healing'), ...line }).strict(),
  ])
  .refine(
    ({ formula: base, scaling: grows }) => {
      if (grows?.by !== 'slot') return true;
      // A formula already refused is not refused again for its size
      if (!addedTerms(base) || !addedTerms(grows.add)) return true;
      return addedTerms(plus(base, grows.add, MAX_SLOT_STEPS / grows.every)) !== null;
    },
    { path: ['scaling', 'add'], message: 'scaling-too-big' },
  );

/** After growing too; the SRD's most is Magic Missile's 11, with a 9th-level slot. */
const MAX_PROJECTILES = 20;
const count = z.number().int().min(1).max(MAX_PROJECTILES);

export const spellMechanicsSchema = z
  .object({
    /** The spell attack made when the spell is cast. */
    attack: z.enum(['melee', 'ranged']).optional(),
    /** The save against the spell when it is cast. */
    save: z
      .object({
        ability: z.enum(SPELL_SAVE_ABILITIES),
        onSuccess: z.enum(SPELL_SAVE_SUCCESSES),
      })
      .strict()
      .optional(),
    /**
     * Darts, rays or beams: each one makes the attack and rolls the lines on its own. Who each one
     * hits is the caster's choice, not here. Left out for a spell that does its thing once.
     */
    projectiles: z
      .object({
        count,
        scaling: z
          .discriminatedUnion('by', [
            z.object({ by: z.literal('slot'), every: slotLevels, add: count }).strict(),
            byCharacter(count),
          ])
          .optional(),
      })
      .strict()
      .refine(
        ({ count: base, scaling: grows }) =>
          grows?.by !== 'slot' ||
          base + grows.add * (MAX_SLOT_STEPS / grows.every) <= MAX_PROJECTILES,
        { path: ['scaling', 'add'], message: 'too-many-projectiles' },
      )
      .optional(),
    /**
     * The damage and healing lines at the cast, each with its own type and growth (Ice Storm). Empty
     * for a spell that only asks for an attack or a save (Hold Person).
     */
    effects: z.array(effect).max(MAX_SPELL_EFFECTS),
    /**
     * The same attack or save, with the same lines, is made again later in the duration: on the
     * caster's next turns, or by whoever enters the area. Not the save that ends a condition.
     */
    repeats: z.literal(true).optional(),
    partial: z
      .array(z.enum(SPELL_PARTIAL_REASONS))
      .min(1)
      .refine((reasons) => new Set(reasons).size === reasons.length, 'duplicate')
      .optional(),
  })
  .strict()
  .superRefine((mechanics, ctx) => {
    const issue = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: 'custom', path, message });
    const { attack, save, effects, projectiles } = mechanics;
    // Two rolls that gate different lines (Ice Knife) don't fit: the block has one gate for all
    if (attack && save) issue(['save'], 'attack-or-save');
    if (!attack && !save && effects.length === 0) issue(['effects'], 'empty');
    if (save?.onSuccess === 'half' && !effects.some(({ kind }) => kind === 'damage')) {
      issue(['save', 'onSuccess'], 'half-without-damage');
    }
    if (projectiles && effects.length === 0) issue(['projectiles'], 'projectiles-without-effect');
  });

export type SpellMechanics = z.infer<typeof spellMechanicsSchema>;

/**
 * Whether the growth fits the spell's level: a cantrip takes no slot, so it grows by character
 * level, and a levelled spell by the slot. Checked by the spell's schema, which knows the level.
 */
export function mechanicsFitLevel(mechanics: SpellMechanics | undefined, level: number): boolean {
  if (!mechanics) return true;
  const expected = level === 0 ? 'character' : 'slot';
  return [mechanics.projectiles, ...mechanics.effects].every(
    (grows) => !grows?.scaling || grows.scaling.by === expected,
  );
}
