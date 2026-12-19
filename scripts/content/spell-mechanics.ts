import { createHash } from 'node:crypto';
import { z } from 'zod';

import type { DamageType } from '@shared/systems/dnd5e/content/creature.schema';
import { DAMAGE_TYPES } from '@shared/systems/dnd5e/content/creature.schema';
import {
  type SpellMechanics,
  spellMechanicsSchema,
} from '@shared/systems/dnd5e/content/spell-mechanics.schema';
import type { SpellData } from '@shared/systems/dnd5e/content/spell.schema';

import { SPELL_REVIEW, type SpellReview } from './spell-mechanics-review';

/*
 * The `mechanics` of the SRD spells (R401), read once, at import time, out of the wording both SRDs
 * repeat ("makes a Dexterity saving throw, taking 8d6 Fire damage on a failed save or half as much
 * damage on a successful one"). What the wording alone doesn't settle (does it happen again? is
 * another number left out?) comes from the hand-made review in spell-mechanics-review.ts, and a
 * spell the block can't hold is named, with the reason, in spell-mechanics-coverage.json.
 *
 * The same reading runs over three texts and must give the same block: the 5etools text (the
 * import), the text the app serves (content/dnd5e/spell-mechanics.unit.test.ts) and the SRD PDF, which decides
 * (check-spell-mechanics.ts).
 */

/** Why a spell whose text has a roll or a number has no `mechanics`. */
const LEFT_OUT_REASONS = [
  /** The damage type is the caster's choice, or their alignment's. */
  'choice-of-type',
  /** Nothing is rolled at the cast: a later turn or action, an area entered, a trigger. */
  'ongoing',
  /** Rolled only when something else is the case (a teleport that goes wrong). */
  'conditional',
  /** Dice added to another attack, or a weapon that changes (Hunter's Mark, Shillelagh). */
  'attack-rider',
  /** The caster picks, or a die picks, between effects with their own numbers (Arcane Hand). */
  'several-options',
  /** Two rolls that decide different things: an attack and a save, or damage and then a save. */
  'two-rolls',
  /** A total of hit points shared out or compared, not damage or healing of a target. */
  'pool',
  'temporary-hit-points',
  'hit-point-maximum',
  /** The target regains all its hit points: no number. */
  'all-hit-points',
  /** The numbers are the stat block's of what the spell calls or animates. */
  'summon',
  /** The caster makes the save, against a fixed DC. */
  'caster-save',
  /** The dice are for something else: a bonus to other rolls, a table, a number of turns. */
  'other-dice',
  /** The text only talks about damage, hit points or saves: the spell has no roll to hold. */
  'mention',
] as const;

const spellId = z.string().regex(/^[a-z0-9-]+$/);

const sourceCoverage = z
  .object({
    leftOut: z.record(spellId, z.enum(LEFT_OUT_REASONS)),
    /**
     * The spells with `mechanics`, each compared with its own entry in the SRD PDF: the page, and a
     * digest of the block compared, so a block changed later has to be compared again. Written by
     * `npm run content:check-spells`. It only grows: a spell here always keeps its `mechanics`.
     */
    checked: z.record(
      spellId,
      z.object({ page: z.number().int().min(1), digest: z.string().length(12) }).strict(),
    ),
  })
  .strict();

export const spellCoverageSchema = z
  .object({ 'srd-5.1': sourceCoverage, 'srd-5.2': sourceCoverage })
  .strict();
export type SpellCoverage = z.infer<typeof spellCoverageSchema>;
export type SpellSourceId = keyof SpellCoverage;

export const digestOf = (mechanics: SpellMechanics) =>
  createHash('sha256').update(JSON.stringify(mechanics)).digest('hex').slice(0, 12);

/** Any sign of a roll or of hit points: a text with one needs `mechanics` or a reason without it. */
export const hasRollSigns = (text: string) =>
  /\d+ ?d ?\d|\bd\d|saving throw|spell attack|\bdamage\b|hit points?\b/i.test(text);

const ABILITIES = {
  strength: 'STR',
  dexterity: 'DEX',
  constitution: 'CON',
  intelligence: 'INT',
  wisdom: 'WIS',
  charisma: 'CHA',
} as const;

const AMOUNT = String.raw`(\d+d\d+(?: ?\+ ?\d+)?|\d+)`;
const TYPE = `(${DAMAGE_TYPES.join('|')})`;
const PLUS_ABILITY = String.raw`(?:\+|plus) your spellcasting ability modifier`;

const ATTACK = /\bmake (?:a|one) (melee|ranged) spell attack/;
const SAVE = new RegExp(
  String.raw`\b(?:makes?|succeeds? on|fails) (?:an? )?(${Object.keys(ABILITIES).join('|')}) saving throw`,
);
const DAMAGE = new RegExp(
  `${AMOUNT} ${TYPE} damage(?: and ${AMOUNT} ${TYPE} damage(?! at the end))?`,
);
const DAMAGE_PLUS_ABILITY = new RegExp(`${TYPE} damage equal to ${AMOUNT} ${PLUS_ABILITY}`);
const HEALING = new RegExp(`(?:regains?|restoring) ${AMOUNT} hit points`);
const HEALING_PLUS_ABILITY = new RegExp(
  `regains? (?:a number of )?hit points equal to ${AMOUNT} ${PLUS_ABILITY}`,
);
/** "…the bludgeoning damage increases by 1d8 for each slot level above 4th" */
const SLOT_GROWTH = new RegExp(
  String.raw`([^.]*?)\bincreases? by ${AMOUNT}\b[^.]*? for (?:each|every)( two)? (?:spell )?slot levels? above (?:the )?(\d)`,
);
const TOTAL = `(${AMOUNT.slice(1, -1)})`;
const CANTRIP_GROWTH = new RegExp(
  String.raw`5(?:th level)? \(${TOTAL}\), 11(?:th level)? \(${TOTAL}\), and 17(?:th level)? \(${TOTAL}\)`,
);
const BEAMS =
  /two beams at (?:5th level|level 5), three beams at (?:11th level|level 11), and four beams at (?:17th level|level 17)/;
const PROJECTILES = /\b(?:creates?|hurl) three (?:\w+ )?(?:darts|rays)/;
const ONE_MORE = /\b(?:one more dart|one additional ray) for each (?:spell )?slot level above (\d)/;

const amount = (text: string) => text.replace(/ ?\+ ?/, ' + ');

type Effect = SpellMechanics['effects'][number];

/** The text's first damage or healing, and what comes after it. */
function effectsOf(text: string): { effects: Effect[]; rest: string } {
  const found = (match: RegExpExecArray, effects: Effect[]) => ({
    effects,
    rest: text.slice(match.index + match[0].length),
  });
  const plus = DAMAGE_PLUS_ABILITY.exec(text);
  const plain = DAMAGE.exec(text);
  if (plus && (!plain || plus.index < plain.index)) {
    const [, type, formula] = plus;
    const damageType = type as DamageType;
    return found(plus, [
      { kind: 'damage', damageType, formula: amount(formula), addAbility: true },
    ]);
  }
  if (plain) {
    const [, first, firstType, second, secondType] = plain;
    const damage = (formula: string, type: string): Effect => ({
      kind: 'damage',
      damageType: type as DamageType,
      formula: amount(formula),
    });
    return found(plain, [
      damage(first, firstType),
      ...(second ? [damage(second, secondType)] : []),
    ]);
  }
  const healingPlus = HEALING_PLUS_ABILITY.exec(text);
  if (healingPlus) {
    return found(healingPlus, [
      { kind: 'healing', formula: amount(healingPlus[1]), addAbility: true },
    ]);
  }
  const healing = HEALING.exec(text);
  return healing
    ? found(healing, [{ kind: 'healing', formula: amount(healing[1]) }])
    : { effects: [], rest: '' };
}

/**
 * Whether a success halves the damage just read. `rest` is the text after it, looked at only up to
 * the spell's next damage: in Storm of Vengeance the half is the later lightning's.
 */
const takesHalf = (rest: string) =>
  /half the initial damage/.test(rest) ||
  /half as much/.test(rest.slice(0, DAMAGE.exec(rest)?.index));

/** Each line with its growth: all of them, or only the ones whose type the text names (Ice Storm). */
function withSlotGrowth(text: string, level: number, effects: Effect[]): Effect[] {
  const growth = SLOT_GROWTH.exec(text);
  if (!growth) return effects;
  const [, subject, add, two, above] = growth;
  if (Number(above) !== level) throw new Error(`grows from level ${above}, not ${level}`);
  const scaling = { by: 'slot', every: two ? 2 : 1, add: amount(add) } as const;
  const isNamed = (effect: Effect) =>
    effect.kind === 'damage' && subject.includes(`${effect.damageType} damage`);
  const some = effects.length > 1 && effects.some(isNamed);
  return effects.map((effect) => (some && !isNamed(effect) ? effect : { ...effect, scaling }));
}

function withCantripGrowth(text: string, effects: Effect[]): Effect[] {
  const growth = CANTRIP_GROWTH.exec(text);
  if (!growth) return effects;
  const at = { '5': growth[1], '11': growth[2], '17': growth[3] };
  return effects.map((effect) => ({ ...effect, scaling: { by: 'character', at } }));
}

function projectilesOf(text: string, level: number): SpellMechanics['projectiles'] {
  if (BEAMS.test(text)) {
    return { count: 1, scaling: { by: 'character', at: { '5': 2, '11': 3, '17': 4 } } };
  }
  if (!PROJECTILES.test(text)) return undefined;
  const more = ONE_MORE.exec(text);
  if (Number(more?.[1]) !== level) throw new Error('projectiles without their growth');
  return { count: 3, scaling: { by: 'slot', every: 1, add: 1 } };
}

const diceIn = (text: string) => new Set(text.toLowerCase().match(/\d+d\d+/g) ?? []);

/**
 * Dice the text has and the block doesn't. Unless the block owns up to them (`partial`) or the
 * review says what else they are for, the reading missed something.
 */
export function diceLeftOut(
  source: SpellSourceId,
  id: string,
  mechanics: SpellMechanics,
  plainText: string,
): string[] {
  if (mechanics.partial) return [];
  const block = diceIn(JSON.stringify(mechanics));
  const other = SPELL_REVIEW[source][id]?.otherDice ?? [];
  return [...diceIn(plainText)].filter((dice) => !block.has(dice) && !other.includes(dice));
}

/**
 * The spell's block, out of its plain text (no tags) with the higher-level part after it. Stops
 * when the text has something the block would silently miss: the spell then needs a line in the
 * review, or a reason in the coverage file.
 */
export function mechanicsFromText(
  source: SpellSourceId,
  { id, level }: Pick<SpellData, 'id' | 'level'>,
  plainText: string,
): SpellMechanics {
  const text = plainText.replace(/’/g, "'").replace(/\s+/g, ' ').toLowerCase();
  const review: SpellReview = SPELL_REVIEW[source][id] ?? {};
  const stop = (why: string): never => {
    throw new Error(`${source} ${id}: ${why}`);
  };
  try {
    const attack = ATTACK.exec(text);
    const save = SAVE.exec(text);
    if (attack && save && !review.laterSave) stop('an attack and a save');
    const { effects: lines, rest } = review.nothingAtCast
      ? { effects: [], rest: '' }
      : effectsOf(text);
    const upcastChoice = review.partial?.includes('upcast-choice');
    const effects =
      level === 0
        ? withCantripGrowth(text, lines)
        : upcastChoice
          ? lines
          : withSlotGrowth(text, level, lines);
    const projectiles = projectilesOf(text, level);
    if (level === 0 && !projectiles && effects.some(({ scaling }) => !scaling)) {
      stop('a cantrip that does not grow');
    }
    return spellMechanicsSchema.parse({
      ...(attack && { attack: attack[1] }),
      ...(save &&
        !attack && {
          save: {
            ability: ABILITIES[save[1] as keyof typeof ABILITIES],
            onSuccess: review.onSuccess ?? (takesHalf(rest) ? 'half' : 'none'),
          },
        }),
      ...(projectiles && { projectiles }),
      effects,
      ...(review.repeats && { repeats: true }),
      ...(review.partial && { partial: review.partial }),
    });
  } catch (error) {
    return stop((error as Error).message);
  }
}
