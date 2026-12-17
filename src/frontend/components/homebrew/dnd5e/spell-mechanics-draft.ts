import { DiceError } from '@shared/dice/errors';
import { DICE_LIMITS, type Term, parse } from '@shared/dice/parse';
import type { DAMAGE_TYPES } from '@shared/systems/dnd5e/content/creature.schema';
import {
  type SPELL_SAVE_ABILITIES,
  type SPELL_SAVE_SUCCESSES,
  type SpellMechanics,
  spellMechanicsSchema,
} from '@shared/systems/dnd5e/content/spell-mechanics.schema';

/*
 * A spell's `mechanics` (R401) as the homebrew form has it: what is typed stays as typed, also what
 * the current choice hides (the growth written before the spell turned into a cantrip), until it is
 * saved. Nothing here reads the spell's description.
 */

/** How a number grows: every one or two slot levels, or at character levels 5, 11 and 17. */
export type GrowthMode = 'none' | 'slot1' | 'slot2' | 'character';

export const CHARACTER_LEVELS = ['5', '11', '17'] as const;
type CharacterLevel = (typeof CHARACTER_LEVELS)[number];

export interface GrowthDraft {
  mode: GrowthMode;
  /** What each step adds, when it grows by the slot. */
  add: string;
  /** The whole value from each level on, when it grows with the character. */
  at: Record<CharacterLevel, string>;
}

export interface LineDraft {
  /** Tells the lines apart on screen while they come and go; not saved. */
  id: number;
  kind: 'damage' | 'healing';
  formula: string;
  /** Empty until the person chooses it. */
  damageType: (typeof DAMAGE_TYPES)[number] | '';
  addAbility: boolean;
  growth: GrowthDraft;
}

export interface MechanicsDraft {
  gate: 'none' | 'melee' | 'ranged' | 'save';
  /** Empty until chosen: a default here would be a rule nobody wrote. */
  ability: (typeof SPELL_SAVE_ABILITIES)[number] | '';
  onSuccess: (typeof SPELL_SAVE_SUCCESSES)[number] | '';
  lines: LineDraft[];
  projectiles: { count: string; growth: GrowthDraft } | null;
  /** Saved fields this form only shows, and gives back as they came. */
  kept: Pick<SpellMechanics, 'repeats' | 'partial'>;
}

const NO_GROWTH: GrowthDraft = { mode: 'none', add: '', at: { '5': '', '11': '', '17': '' } };

export const EMPTY_MECHANICS: MechanicsDraft = {
  gate: 'none',
  ability: '',
  onSuccess: '',
  lines: [],
  projectiles: null,
  kept: {},
};

export const newLine = (
  { lines }: MechanicsDraft,
  kind: LineDraft['kind'],
  damageType: LineDraft['damageType'] = '',
): LineDraft => ({
  id: Math.max(-1, ...lines.map((line) => line.id)) + 1,
  kind,
  formula: '',
  damageType,
  addAbility: false,
  growth: NO_GROWTH,
});

export const newProjectiles = (): MechanicsDraft['projectiles'] => ({
  count: '',
  growth: NO_GROWTH,
});

type SavedGrowth =
  | SpellMechanics['effects'][number]['scaling']
  | NonNullable<SpellMechanics['projectiles']>['scaling'];

function growthDraftOf(saved: SavedGrowth): GrowthDraft {
  if (!saved) return NO_GROWTH;
  if (saved.by === 'slot') {
    return { ...NO_GROWTH, mode: saved.every === 2 ? 'slot2' : 'slot1', add: String(saved.add) };
  }
  const { at } = saved;
  return {
    ...NO_GROWTH,
    mode: 'character',
    at: { '5': String(at['5']), '11': String(at['11']), '17': String(at['17']) },
  };
}

export function mechanicsDraftOf(saved: SpellMechanics | undefined): MechanicsDraft | null {
  if (!saved) return null;
  const { attack, save, effects, projectiles, repeats, partial } = saved;
  return {
    gate: attack ?? (save ? 'save' : 'none'),
    ability: save?.ability ?? '',
    onSuccess: save?.onSuccess ?? '',
    lines: effects.map((line, id) => ({
      id,
      kind: line.kind,
      formula: line.formula,
      damageType: line.kind === 'damage' ? line.damageType : '',
      addAbility: line.addAbility === true,
      growth: growthDraftOf(line.scaling),
    })),
    projectiles: projectiles
      ? { count: String(projectiles.count), growth: growthDraftOf(projectiles.scaling) }
      : null,
    kept: { ...(repeats && { repeats }), ...(partial && { partial }) },
  };
}

function scalingOf<T>({ mode, add, at }: GrowthDraft, read: (text: string) => T) {
  if (mode === 'none') return {};
  return {
    scaling:
      mode === 'character'
        ? {
            by: 'character',
            at: { '5': read(at['5']), '11': read(at['11']), '17': read(at['17']) },
          }
        : { by: 'slot', every: mode === 'slot2' ? 2 : 1, add: read(add) },
  };
}

const trimmed = (text: string) => text.trim();
/** Only plain digits are a count: not "1e1", "0x5" or "+3". */
const whole = (text: string) => {
  const digits = text.trim();
  if (digits === '') return undefined;
  return /^\d+$/.test(digits) ? Number(digits) : NaN;
};

/** The block as the server gets it; the schema says whether it is one. */
export function mechanicsInputOf(draft: MechanicsDraft): unknown {
  const { gate, ability, onSuccess, lines, projectiles, kept } = draft;
  return {
    ...((gate === 'melee' || gate === 'ranged') && { attack: gate }),
    ...(gate === 'save' && { save: { ability, onSuccess } }),
    ...(projectiles && {
      projectiles: { count: whole(projectiles.count), ...scalingOf(projectiles.growth, whole) },
    }),
    effects: lines.map(({ kind, formula, damageType, addAbility, growth }) => ({
      kind,
      ...(kind === 'damage' && { damageType }),
      formula: formula.trim(),
      ...(addAbility && { addAbility }),
      ...scalingOf(growth, trimmed),
    })),
    ...kept,
  };
}

export type FormulaProblem =
  'empty' | 'faces' | 'words' | 'minus' | 'quantity' | 'terms' | 'long' | 'limits' | 'syntax';

/** Why a line's dice can't be used, for the form's words; null when they can. */
export function formulaProblem(text: string): FormulaProblem | null {
  let terms: Term[];
  try {
    ({ terms } = parse(text, { tags: [] }));
  } catch (error) {
    if (!(error instanceof DiceError)) throw error;
    if (error.code === 'empty') return 'empty';
    if (error.code === 'bad-faces') return 'faces';
    if (error.code === 'bad-quantity') return 'quantity';
    if (error.code === 'too-many-terms') return 'terms';
    if (error.code === 'too-long') return 'long';
    if (error.code !== 'syntax' && error.code !== 'unknown-tag') return 'limits';
    // "1d8 + DEX", "1d8 + mod": the modifier has its own box
    return /[^\W\d_]{2,}/u.test(text) ? 'words' : 'syntax';
  }
  if (terms.some((term) => term.sign === -1)) return 'minus';
  return terms.every((term) => term.kind === 'number' && term.value === 0) ? 'empty' : null;
}

/** The growth choices a spell of this level has; both kinds while the level isn't known. */
export function growthModesOf(level: number | null): GrowthMode[] {
  if (level === null) return ['none', 'slot1', 'slot2', 'character'];
  return level === 0 ? ['none', 'character'] : ['none', 'slot1', 'slot2'];
}

/** A growth of the other kind, left from before the spell's level changed. */
export const growthMisfits = ({ mode }: GrowthDraft, level: number | null) =>
  !growthModesOf(level).includes(mode);

export function anyGrowthMisfits(draft: MechanicsDraft | null, level: number | null): boolean {
  if (!draft) return false;
  return [draft.projectiles, ...draft.lines].some(
    (part) => part && growthMisfits(part.growth, level),
  );
}

export type MechanicsProblem =
  | `formula.${FormulaProblem}`
  | 'formula.grown'
  | 'damageType'
  | 'ability'
  | 'onSuccess'
  | 'halfWithoutDamage'
  | 'empty'
  | 'count'
  | 'countGrown'
  | 'countWithoutLine';

/** The first problem of each field, by its path in the block (`effects.0.formula`). */
export function mechanicsProblems(draft: MechanicsDraft): Record<string, MechanicsProblem> {
  const result = spellMechanicsSchema.safeParse(mechanicsInputOf(draft));
  const problems: Record<string, MechanicsProblem> = {};
  for (const { path, message } of result.error?.issues ?? []) {
    problems[path.join('.')] ??= problemAt(draft, path, message);
  }
  return problems;
}

function problemAt(
  draft: MechanicsDraft,
  path: readonly PropertyKey[],
  message: string,
): MechanicsProblem {
  const [part, index, field, , level] = path;
  if (part === 'save') {
    if (index === 'ability') return 'ability';
    return message === 'half-without-damage' ? 'halfWithoutDamage' : 'onSuccess';
  }
  if (part === 'projectiles') {
    if (message === 'projectiles-without-effect') return 'countWithoutLine';
    return message === 'too-many-projectiles' ? 'countGrown' : 'count';
  }
  const line = draft.lines[index as number];
  if (!line) return 'empty';
  if (field === 'damageType') return 'damageType';
  if (message === 'scaling-too-big') return 'formula.grown';
  const text =
    field === 'formula'
      ? line.formula
      : level === undefined
        ? line.growth.add
        : line.growth.at[level as CharacterLevel];
  return `formula.${formulaProblem(text) ?? 'syntax'}`;
}

export const FORMULA_MAX = DICE_LIMITS.maxLength;

/** The block in the parts the form names, to say which ones another edit changed. */
export const mechanicsParts = (draft: MechanicsDraft | null) => ({
  mechanicsGate: draft && {
    gate: draft.gate,
    ...(draft.gate === 'save' && { ability: draft.ability, onSuccess: draft.onSuccess }),
  },
  mechanicsLines: draft?.lines ?? [],
  mechanicsProjectiles: draft?.projectiles ?? null,
  mechanicsKept: draft?.kept ?? {},
});
