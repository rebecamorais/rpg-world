import { z } from 'zod';

import { ITEM_KEY, SPELL_KEY } from '@shared/content/content-key';
import { httpUrlOrEmpty, optional, optionalQuery } from '@shared/http/validation';
import {
  hiddenActionsSchema,
  savedActionsSchema,
} from '@shared/systems/dnd5e/actions/saved-actions';
import { CHOICE_KEY } from '@shared/systems/dnd5e/class-choices';
import {
  CUSTOM_CLASS_ID,
  MAX_CLASSES,
  MAX_LEVEL,
  MIN_CLASSES,
  totalLevel,
} from '@shared/systems/dnd5e/class-levels';
import { CLASS_IDS } from '@shared/systems/dnd5e/class-match';
import {
  MAX_RESOURCE_DESCRIPTION,
  RESOURCE_KEY,
  RESOURCE_SOURCES,
} from '@shared/systems/dnd5e/class-resources';
import { ATTRIBUTE_KEYS, SKILL_KEYS, type SkillKey } from '@shared/systems/dnd5e/constants';
import { EDITIONS } from '@shared/systems/dnd5e/content/editions';
import { HIT_DIE_OPTIONS } from '@shared/systems/dnd5e/hit-dice';
import { LANGUAGE_IDS, type LanguageId } from '@shared/systems/dnd5e/languages';
import { ARMOR_IDS } from '@shared/systems/dnd5e/proficiencies';
import type { AttributeKey } from '@shared/systems/dnd5e/types';
import { type SystemId, parseSystemId } from '@shared/systems/registry';

// Shape and sanity limits only. Game rules (name required, max HP >= 1...) stay in the domain,
// which reports them with translated error codes.

const SMALLINT = { min: -32_768, max: 32_767 };
const text = (max = 100) => z.string().max(max);
const int = (min: number, max: number) => z.number().int().min(min).max(max);

export const spellKeySchema = z.string().max(200).regex(SPELL_KEY);

const attributeKey = z.enum(ATTRIBUTE_KEYS as [AttributeKey, ...AttributeKey[]]);
const skillKey = z.enum(SKILL_KEYS as [SkillKey, ...SkillKey[]]);

/** Hit dice spent of each type, on a sheet whose classes have different ones. */
const spentByDie = z.partialRecord(z.enum(HIT_DIE_OPTIONS), int(0, 1_000));

/** Picks for the class's choices, by the choice's identity; the use cases keep only valid ones. */
const classChoices = z
  .record(z.string().max(100).regex(CHOICE_KEY), z.array(text()).max(30))
  // Every pick of the twelve classes, initial or not, on both editions, is 36
  .refine((choices) => Object.keys(choices).length <= 40);

/** The same shape the `theme_color` column's CHECK takes. */
const accentColor = z.string().regex(/^#(?:[A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/);

/** Any spelling the app has ever used (`dnd5e`, old `DnD_5e`, database `dnd_5e`), read as `SystemId`. */
const systemId = z
  .string()
  .max(40)
  .transform((value) => parseSystemId(value))
  .refine((id): id is SystemId => id !== null);

export const createCharacterSchema = z.object({
  name: text(),
  system: optional(systemId),
  edition: optional(z.enum(EDITIONS)),
  class: optional(text()),
  race: optional(text()),
  level: optional(int(1, 20)),
  kind: optional(z.enum(['pc', 'npc'])),
  classChoices: optional(classChoices),
});

/** GET /api/characters: playable characters, or the GM's enemy sheets with ?kind=npc. */
export const charactersQuerySchema = z.object({
  kind: optionalQuery(z.enum(['pc', 'npc'])).transform((kind) => kind ?? 'pc'),
});

export const duplicateCharacterSchema = z.object({ name: text().min(1) });

const recovery = z.object({
  rest: z.enum(['short', 'long']),
  amount: z.union([z.literal('all'), int(1, 1_000)]),
  fromLevel: optional(int(1, 20)),
});

/**
 * Ids, never names, as the sheet stores them: armor and languages from their lists, weapons and
 * tools by item id. The player's own text goes in `own`.
 */
const proficiencyId = z
  .string()
  .max(64)
  .regex(/^[a-z0-9-]+$/);
const proficiencyList = (id: z.ZodType<string>) =>
  z.object({
    added: optional(z.array(id).max(50)),
    own: optional(z.array(text().min(1)).max(50)),
    off: optional(z.array(id).max(50)),
  });

const proficiencies = z.object({
  armor: optional(proficiencyList(z.enum(ARMOR_IDS))),
  weapons: optional(proficiencyList(proficiencyId)),
  tools: optional(proficiencyList(proficiencyId)),
  languages: optional(proficiencyList(z.enum(LANGUAGE_IDS as [LanguageId, ...LanguageId[]]))),
});

const resourceState = z.object({
  used: int(0, 1_000),
  hidden: optional(z.boolean()),
  overrides: optional(
    z.object({
      max: optional(int(0, 1_000)),
      recovery: optional(z.array(recovery).max(4)),
      color: optional(text(32)),
      name: optional(text()),
      description: optional(text(MAX_RESOURCE_DESCRIPTION)),
    }),
  ),
  custom: optional(
    z.object({
      name: text(),
      max: int(0, 1_000),
      recovery: z.array(recovery).max(4),
      color: optional(text(32)),
      description: optional(text(MAX_RESOURCE_DESCRIPTION)),
      source: z.enum(RESOURCE_SOURCES),
    }),
  ),
});

/** The level in each class (MULTI-D1): two or more, each once, up to level 20 in all. */
const classLevels = z
  .array(
    z.object({
      classId: z.union([
        z.enum(CLASS_IDS),
        z.custom<`custom:${string}`>((id) => typeof id === 'string' && CUSTOM_CLASS_ID.test(id)),
      ]),
      name: optional(text().min(1)),
      level: int(1, MAX_LEVEL),
      subclass: optional(text()),
    }),
  )
  .min(MIN_CLASSES)
  .max(MAX_CLASSES)
  .refine((levels) => new Set(levels.map(({ classId }) => classId)).size === levels.length)
  .refine((levels) => levels.every(({ classId, name }) => !!name === classId.startsWith('custom:')))
  .refine((levels) => totalLevel(levels) <= MAX_LEVEL);

export const characterUpdatesSchema = z.object({
  name: optional(text()),
  avatarUrl: optional(httpUrlOrEmpty),
  sheetBackgroundUrl: optional(httpUrlOrEmpty),
  accentColor: optional(accentColor),
  class: optional(text()),
  race: optional(text()),
  subclass: optional(text()),
  background: optional(text()),
  alignment: optional(text()),
  level: optional(int(1, 20)),
  xp: optional(int(0, 10_000_000)),

  ac: optional(int(0, 1_000)),
  // `true` follows the calculated AC, `false` goes back to the typed one; `ac` alone sets it by hand
  acAutomatic: optional(z.boolean()),
  speed: optional(z.number().min(0).max(10_000)),
  initiative: optional(int(-1_000, 1_000)),
  hpCurrent: optional(int(SMALLINT.min, SMALLINT.max)),
  hpMax: optional(int(SMALLINT.min, SMALLINT.max)),
  hpTemp: optional(int(0, SMALLINT.max)),
  passivePerception: optional(int(0, 1_000)),

  attributes: optional(z.partialRecord(attributeKey, int(1, 99))),
  skills: optional(
    z.partialRecord(
      skillKey,
      z.object({ isProficient: z.boolean(), expertise: optional(z.boolean()) }),
    ),
  ),
  savingThrowProficiencies: optional(z.partialRecord(attributeKey, z.boolean())),
  proficiencies: optional(proficiencies),

  hitDice: optional(
    z.union([
      z.object({
        die: optional(z.enum(HIT_DIE_OPTIONS)),
        spent: int(0, 1_000),
        spentByDie: optional(spentByDie),
      }),
      // How it was sent before 2026-11: a tab left open or an offline queue may still send it
      z.object({ total: text(20), current: int(0, 1_000) }),
    ]),
  ),
  deathSaves: optional(z.object({ successes: int(0, 3), failures: int(0, 3) })),
  inspiration: optional(z.boolean()),

  spellcastingSystem: optional(z.enum(['slots', 'points'])),
  spellcastingAbility: optional(attributeKey),
  // `null` goes back to the automatic number (FICHA-11); left out, the saved one stays
  spellSaveDc: int(-100, 100).nullable().optional(),
  spellAttackBonus: int(-100, 100).nullable().optional(),
  spellSlots: optional(
    z.record(z.string().regex(/^[1-9]$/), z.object({ max: int(0, 100), used: int(0, 100) })),
  ),
  spellPoints: optional(z.object({ max: int(0, 10_000), current: int(0, 10_000) })),

  edition: optional(z.enum(EDITIONS)),
  resources: optional(
    z
      .record(z.string().max(200).regex(RESOURCE_KEY), resourceState)
      .refine((boxes) => Object.keys(boxes).length <= 100),
  ),
  /** Merged by the choice's identity; a choice sent with no picks has them removed. */
  classChoices: optional(classChoices),
  // `null` goes back to one level for every class; left out, the saved levels stay
  classLevels: classLevels.nullable().optional(),
  /** The whole list, as the sheet has it. */
  dismissedChoices: optional(z.array(z.string().max(100).regex(CHOICE_KEY)).max(50)),
  /** The whole list of saved actions; the formulas are checked by the use case (dice engine). */
  actions: optional(savedActionsSchema),
  /** The whole list of hidden generated actions (`gen:` ids). */
  hiddenActions: optional(hiddenActionsSchema),
});

/**
 * What a tap during play spends, as final counts with the limits of the fields they live in: the
 * server puts them on the stored sheet, whatever its maximum is now (see `applyPlay`).
 */
const playChangesSchema = z.object({
  spellSlotsUsed: optional(z.record(z.string().regex(/^[1-9]$/), int(0, 100))),
  hitDiceSpent: optional(int(0, 1_000)),
  hitDiceSpentByDie: optional(spentByDie),
  resourcesUsed: optional(
    z
      .record(z.string().max(200).regex(RESOURCE_KEY), int(0, 1_000))
      .refine((boxes) => Object.keys(boxes).length <= 100),
  ),
  spellPointsCurrent: optional(int(0, 10_000)),
});

export const updateCharacterSchema = z.object({
  updates: characterUpdatesSchema,
  play: playChangesSchema.optional(),
  /** The revision the client last saw; without it the save goes on top of what is there. */
  revision: z.number().int().min(0).optional(),
});

export const toggleSpellSchema = z.object({
  id: spellKeySchema,
  action: z.enum(['learn', 'forget', 'prepare', 'unprepare']),
});

export const localeQuerySchema = z.object({
  locale: optionalQuery(text(10)).transform((locale) => locale ?? 'en'),
});

const itemParamsFields = { id: z.uuid(), itemId: z.uuid() };
export const inventoryItemParamsSchema = z.object(itemParamsFields);

const quantity = int(1, 9999);

export const addInventoryItemSchema = z.object({
  ref: z.string().max(200).regex(ITEM_KEY),
  containerId: z.uuid(),
  quantity,
  key: z.uuid().optional(),
  /** An undo brings the stack back as it was. */
  equipped: z.boolean().optional(),
  /** The armor a generic magic armor is made of (its full key): an undo brings it back too. */
  base: z.string().max(120).regex(ITEM_KEY).optional(),
});

const setItemQuantitySchema = z.object({ quantity });

/** An idempotency key: the same request sent twice is applied once. */
const operationKey = z.uuid();

/** Adding to (or taking from) the quantity, instead of the final value. */
const changeItemQuantitySchema = z.object({ delta: int(-9999, 9999), key: operationKey });

/** The absolute quantity (the app before operations) or a change. */
export const itemQuantityBodySchema = z.union([setItemQuantitySchema, changeItemQuantitySchema]);

/**
 * A character's entry also takes the equipped flag (a weapon, armor or shield at hand), and the
 * armor a generic magic armor is made of (the base's full key, one the item accepts).
 */
export const characterItemBodySchema = z.union([
  setItemQuantitySchema,
  changeItemQuantitySchema,
  z.object({ equipped: z.boolean() }),
  z.object({ armorBase: z.string().max(120).regex(ITEM_KEY), key: operationKey }),
]);

/** Exactly the five coins, whole numbers from 0 to a billion. */
export const setCoinsSchema = z.object({
  containerId: z.uuid(),
  coins: z.strictObject({
    cp: int(0, 1_000_000_000),
    sp: int(0, 1_000_000_000),
    ep: int(0, 1_000_000_000),
    gp: int(0, 1_000_000_000),
    pp: int(0, 1_000_000_000),
  }),
});

const coinDelta = int(-1_000_000_000, 1_000_000_000).optional();

/** How much each coin goes up or down; the coins left out don't change. */
const addCoinsSchema = z.object({
  containerId: z.uuid(),
  delta: z.strictObject({
    cp: coinDelta,
    sp: coinDelta,
    ep: coinDelta,
    gp: coinDelta,
    pp: coinDelta,
  }),
  key: operationKey,
});

const coinValue = int(0, 1_000_000_000).optional();
const someCoins = z.strictObject({
  cp: coinValue,
  sp: coinValue,
  ep: coinValue,
  gp: coinValue,
  pp: coinValue,
});
const sameCoins = (a: object, b: object) =>
  Object.keys(a).sort().join() === Object.keys(b).sort().join();

/**
 * The final value of the coins typed by hand, and what each one was on the screen (`expected`):
 * the same coins in both, at least one.
 */
const typedCoinsSchema = z
  .object({ containerId: z.uuid(), coins: someCoins, expected: someCoins, key: operationKey })
  .refine(({ coins, expected }) => Object.keys(coins).length > 0 && sameCoins(coins, expected), {
    path: ['expected'],
  });

/** A change to the coins: a `delta` to add (Pay, Receive) or the typed final values. */
export const changeCoinsSchema = z.union([addCoinsSchema, typedCoinsSchema]);
