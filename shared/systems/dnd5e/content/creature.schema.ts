import { z } from 'zod';

import { SKILL_KEYS, type SkillKey } from '../constants/skill';
import type { AttributeKey } from '../types';

/*
 * Creatures of the SRD (the "Monsters" and "Creatures" chapters, and the stat blocks of spells).
 * The numbers a later table or combat tracker reads are data; everything printed in words is text,
 * so it can be translated (decision 2 of the plan 2026-12-08-criaturas-em-arquivo). The text keeps
 * the printed line of each stat (Armor Class, Speed…) as the SRD writes it, which is also how the
 * import is checked against the PDF.
 */

const id = z.string().regex(/^[a-z0-9-]+$/);
const ATTRIBUTES = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'] as const satisfies AttributeKey[];
const attribute = z.enum(ATTRIBUTES);
const skill = z.enum(SKILL_KEYS as [SkillKey, ...SkillKey[]]);
const score = z.number().int().min(0).max(30);
const bonus = z.number().int();
const feet = z.number().int().min(0);

export const CREATURE_SIZES = ['T', 'S', 'M', 'L', 'H', 'G'] as const;
const size = z.enum(CREATURE_SIZES);

export const CREATURE_TYPES = [
  'aberration',
  'beast',
  'celestial',
  'construct',
  'dragon',
  'elemental',
  'fey',
  'fiend',
  'giant',
  'humanoid',
  'monstrosity',
  'ooze',
  'plant',
  'undead',
] as const;

export const DAMAGE_TYPES = [
  'acid',
  'bludgeoning',
  'cold',
  'fire',
  'force',
  'lightning',
  'necrotic',
  'piercing',
  'poison',
  'psychic',
  'radiant',
  'slashing',
  'thunder',
] as const;
const damage = z.enum(DAMAGE_TYPES);

/** "1/8", "1/4", "1/2" and "0" to "30", as the stat block prints it. */
const challenge = z.string().regex(/^(0|1\/8|1\/4|1\/2|[1-9]|[12][0-9]|30)$/);

/** Damage types that always apply, and those that apply only as the text says ("from nonmagical attacks"). */
const damageList = z
  .object({
    always: z.array(damage).min(1).optional(),
    conditional: z.array(damage).min(1).optional(),
  })
  .strict();

export const creatureDataSchema = z
  .object({
    /** Unique within its source, the name as `contentIdFromName` gives it: `giant-rat`. */
    id,
    /**
     * The creature whose stat block this one changes, when the SRD prints it only as a variant box
     * ("Variant: Insect Swarms": `swarm-of-insects`).
     */
    variantOf: id.optional(),
    /** One size, or more when the SRD 5.2.1 offers a choice ("Medium or Small"). */
    size: z.array(size).min(1),
    /** Missing when the block offers a choice (`typeChoices`). */
    type: z.enum(CREATURE_TYPES).optional(),
    /** SRD 5.2.1 Otherworldly Steed: "Celestial, Fey, or Fiend (Your Choice)". */
    typeChoices: z.array(z.enum(CREATURE_TYPES)).min(2).optional(),
    /** The type's tags as identifiers, in English: `goblinoid`, `shapechanger`, `any race`. */
    tags: z.array(z.string().min(1)).min(1).optional(),
    /** A swarm of creatures of this size ("Medium swarm of Tiny beasts"). */
    swarmSize: size.optional(),
    /**
     * Every Armor Class the block prints; the first is the usual one (Ankheg: 14, 11 while prone).
     * Missing when it is a formula of the spell that summons it ("10 + 1 per spell level").
     */
    armorClass: z.array(z.number().int().min(0)).min(1).optional(),
    /** SRD 5.2.1: the initiative bonus the block prints ("Initiative +7 (17)": 7). */
    initiative: bonus.optional(),
    /** Missing when the block prints them in words ("half the hit point maximum of its summoner"). */
    hitPoints: z
      .object({ average: z.number().int().min(1), formula: z.string().min(1) })
      .strict()
      .optional(),
    speed: z
      .object({
        walk: feet.optional(),
        burrow: feet.optional(),
        climb: feet.optional(),
        fly: feet.optional(),
        swim: feet.optional(),
        hover: z.literal(true).optional(),
        /** SRD 5.2.1 Swarm of Insects: one of these modes, at this speed ("Climb or Fly 20 ft."). */
        choice: z
          .object({
            modes: z.array(z.enum(['burrow', 'climb', 'fly', 'swim'])).min(2),
            value: feet,
          })
          .strict()
          .optional(),
      })
      .strict(),
    abilities: z.object(
      Object.fromEntries(ATTRIBUTES.map((a) => [a, score])) as Record<
        (typeof ATTRIBUTES)[number],
        typeof score
      >,
    ),
    /** Saving throw bonuses the block prints (only the proficient ones). */
    savingThrows: z.partialRecord(attribute, bonus).optional(),
    skills: z.partialRecord(skill, bonus).optional(),
    senses: z
      .object({
        blindsight: feet.optional(),
        darkvision: feet.optional(),
        tremorsense: feet.optional(),
        truesight: feet.optional(),
      })
      .strict()
      .optional(),
    passivePerception: z.number().int().min(0),
    damageVulnerabilities: damageList.optional(),
    damageResistances: damageList.optional(),
    damageImmunities: damageList.optional(),
    /** Condition ids, as in `conditions.json`. */
    conditionImmunities: z.array(id).min(1).optional(),
    /** Missing when the block prints "—" (Avatar of Death). */
    challenge: challenge.optional(),
    /** XP of the challenge, as printed (a CR 0 creature gives 0 or 10). */
    xp: z.number().int().min(0),
    /** Challenge in its lair or as part of a coven, when the block prints it. */
    challengeInLair: challenge.optional(),
    challengeInCoven: challenge.optional(),
    /** SRD 5.2.1: the XP when fought in its lair ("XP 5,900, or 7,200 in lair"). */
    xpInLair: z.number().int().min(1).optional(),
    /** How many legendary actions it can take (usually 3). */
    legendaryActions: z.number().int().min(1).optional(),
    /** SRD 5.2.1: legendary action uses in its lair ("3 (4 in Lair)"). */
    legendaryActionsInLair: z.number().int().min(1).optional(),
    /** SRD 5.2.1: the items of its Gear line, by item key; `quantity` when more than one. */
    gear: z
      .array(
        z
          .object({
            item: z.string().regex(/^dnd5e:srd-5\.2:item:[a-z0-9-]+$/),
            quantity: z.number().int().min(2).optional(),
          })
          .strict(),
      )
      .min(1)
      .optional(),
  })
  .strict()
  .refine((c) => (c.type === undefined) !== (c.typeChoices === undefined), {
    message: 'a creature has a type or a choice of types',
  });

const block = z.object({ name: z.string().min(1), description: z.string().min(1) }).strict();
const blocks = z.array(block).min(1).optional();
const line = z.string().min(1).optional();

/** English texts: the name, the printed lines of the stats, and the trait and action blocks. */
export const creatureTextSchema = z
  .object({
    name: z.string().min(1),
    /** "unaligned", "neutral evil", "any alignment". */
    alignment: z.string().min(1),
    /** Printed lines, tags kept: "14 (natural armor), 11 while prone"; "30 ft., fly 60 ft. (hover)". */
    armorClass: z.string().min(1),
    speed: z.string().min(1),
    /** Only when the block prints the hit points in words, not as a number. */
    hitPoints: line,
    /** SRD 5.2.1, a summoned creature: "equals your Proficiency Bonus". */
    proficiencyBonus: line,
    /** SRD 5.2.1: the Gear line ("Chain Shirt, Javelins (6), Morningstar"). */
    gear: line,
    senses: line,
    languages: line,
    damageVulnerabilities: line,
    damageResistances: line,
    damageImmunities: line,
    conditionImmunities: line,
    traits: blocks,
    actions: blocks,
    /** SRD 5.2.1. */
    bonusActions: blocks,
    reactions: blocks,
    /** The paragraph before the legendary actions. */
    legendaryIntro: line,
    legendaryActions: blocks,
    /** The variant boxes the SRD prints with the creature ("Variant: Diseased Giant Rats"). */
    variants: blocks,
  })
  .strict();

/** Texts in a translated language: any field may be missing or "" (see spells). */
export const creatureTranslationSchema = creatureTextSchema
  .extend({
    name: z.string(),
    alignment: z.string(),
    armorClass: z.string(),
    speed: z.string(),
  })
  .partial();

export type CreatureData = z.infer<typeof creatureDataSchema>;
export type CreatureText = z.infer<typeof creatureTextSchema>;
export type CreatureType = (typeof CREATURE_TYPES)[number];
export type DamageType = (typeof DAMAGE_TYPES)[number];
