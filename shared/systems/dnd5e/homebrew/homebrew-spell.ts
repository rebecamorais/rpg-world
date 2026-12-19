import { z } from 'zod';

import { DAMAGE_TYPES } from '../content/creature.schema';
import { EDITIONS } from '../content/editions';
import { mechanicsFitLevel, spellMechanicsSchema } from '../content/spell-mechanics.schema';
import { homebrewKey, parseHomebrewKey } from './homebrew-key';

/*
 * A homebrew spell of D&D 5e (docs/plans/2026-12-13-homebrew-magias.md): the fields the app already
 * reads from an SRD spell (`spellDataSchema`, `spellTextSchema`), with the same words, so the
 * spellbook, the filters and the Grimoire treat it like an SRD spell. Data only, no casting engine.
 * Its attack, save, damage and healing, when filled in, are the same `mechanics` block the SRD files
 * have (R401); nothing rolls from it yet (#400).
 */

export const homebrewSpellKey = (id: string) => homebrewKey('spell', id);

/** The entry id of a homebrew spell key, or null for any other key. */
export const parseHomebrewSpellKey = (key: string): string | null => parseHomebrewKey('spell', key);

export const HOMEBREW_SPELL_NAME_MAX = 80;
export const HOMEBREW_SPELL_DESCRIPTION_MAX = 4000;
export const HOMEBREW_SPELL_HIGHER_LEVEL_MAX = 1000;
/** The material and the reaction's trigger, as short as the SRD writes them. */
export const HOMEBREW_SPELL_SHORT_TEXT_MAX = 300;

/** The schools, as the SRD files write them. */
export const SPELL_SCHOOLS = [
  'abjuration',
  'conjuration',
  'divination',
  'enchantment',
  'evocation',
  'illusion',
  'necromancy',
  'transmutation',
] as const;

/**
 * The classes that have a spell list in both SRDs, by the ids of `classes.json` (M2: the ids the app
 * already uses, never free text). A test keeps them in step with the files.
 */
export const SPELL_LIST_CLASSES = [
  'bard',
  'cleric',
  'druid',
  'paladin',
  'ranger',
  'sorcerer',
  'warlock',
  'wizard',
] as const;

export const SPELL_COMPONENTS = ['V', 'S', 'M'] as const;

/** Casting times of the SRD files; the minutes and hours carry a number. */
export const SPELL_CASTING_TIMES = [
  'action',
  'bonus_action',
  'reaction',
  'minute',
  'hour',
] as const;
export const SPELL_RANGE_UNITS = ['self', 'touch', 'feet', 'mile', 'sight', 'unlimited'] as const;
export const SPELL_DURATION_UNITS = [
  'instantaneous',
  'round',
  'minute',
  'hour',
  'day',
  'special',
] as const;

/** The units that need a number: "60 feet", "10 minutes". */
const RANGE_WITH_VALUE: readonly string[] = ['feet', 'mile'];
const DURATION_WITH_VALUE: readonly string[] = ['round', 'minute', 'hour', 'day'];
const CASTING_WITH_VALUE: readonly string[] = ['minute', 'hour'];

const shortText = z.string().trim().min(1).max(HOMEBREW_SPELL_SHORT_TEXT_MAX);

export const homebrewSpellInputSchema = z
  .object({
    name: z.string().trim().min(1).max(HOMEBREW_SPELL_NAME_MAX),
    /** The rules it was written for: a label, the spell works on sheets of either edition. */
    edition: z.enum(EDITIONS),
    level: z.number().int().min(0).max(9),
    school: z.enum(SPELL_SCHOOLS),
    /** Optional (M2): with none, the spell is in no class's list, only in the person's library. */
    classes: z
      .array(z.enum(SPELL_LIST_CLASSES))
      .max(SPELL_LIST_CLASSES.length)
      .refine((ids) => new Set(ids).size === ids.length, 'duplicate'),
    components: z
      .array(z.enum(SPELL_COMPONENTS))
      .max(SPELL_COMPONENTS.length)
      .refine((codes) => new Set(codes).size === codes.length, 'duplicate'),
    material: shortText.optional(),
    castingTime: z.enum(SPELL_CASTING_TIMES),
    castingValue: z.number().int().min(1).max(1000),
    /** When a reaction or bonus action is taken: "which you take when you see a creature…". */
    trigger: shortText.optional(),
    rangeUnit: z.enum(SPELL_RANGE_UNITS),
    rangeValue: z.number().int().min(1).max(100_000).optional(),
    durationUnit: z.enum(SPELL_DURATION_UNITS),
    durationValue: z.number().int().min(1).max(1000).optional(),
    concentration: z.boolean(),
    ritual: z.boolean(),
    /** For the Grimoire's look and the damage filter, as on an SRD spell. */
    damageType: z.enum(DAMAGE_TYPES).optional(),
    description: z.string().trim().min(1).max(HOMEBREW_SPELL_DESCRIPTION_MAX),
    higherLevel: z.string().trim().min(1).max(HOMEBREW_SPELL_HIGHER_LEVEL_MAX).optional(),
    /**
     * Optional, as on an SRD spell: without it the spell has only its text. On an edit, left out
     * means "not touched" (a tab older than the field) and `null` means "take it out" (M6). Neither
     * is ever saved.
     */
    mechanics: spellMechanicsSchema.nullable().optional(),
  })
  .strict()
  .superRefine((spell, ctx) => {
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    if (Boolean(spell.material) && !spell.components.includes('M')) {
      issue('material', 'material-without-m');
    }
    if (!CASTING_WITH_VALUE.includes(spell.castingTime) && spell.castingValue !== 1) {
      issue('castingValue', 'casting-value-one');
    }
    if (RANGE_WITH_VALUE.includes(spell.rangeUnit) !== (spell.rangeValue !== undefined)) {
      issue('rangeValue', 'range-value');
    }
    if (DURATION_WITH_VALUE.includes(spell.durationUnit) !== (spell.durationValue !== undefined)) {
      issue('durationValue', 'duration-value');
    }
    if (!mechanicsFitLevel(spell.mechanics ?? undefined, spell.level))
      issue('mechanics', 'scaling-level');
  });

export type HomebrewSpellInput = z.infer<typeof homebrewSpellInputSchema>;
