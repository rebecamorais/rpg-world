import { type Term, format, parse } from '@shared/dice/parse';

import type { SpellMechanics } from '../content/spell-mechanics.schema';

/*
 * A spell's `mechanics` at the level it is cast (R401): the same for an SRD spell and a homebrew
 * one. It only works numbers out: which slot is spent, if any, is not its business (R400), and
 * nothing rolls from it yet (M5).
 */

/** What decides how much a spell grows: the slot it is cast with, or the caster for a cantrip. */
interface SpellCast {
  /** The spell's own level, 0 for a cantrip. */
  spellLevel: number;
  /** The slot it is cast with; its own level when left out. A cantrip takes none. */
  slotLevel?: number;
  /** The character's level, not the class's: only cantrips look at it. */
  characterLevel: number;
}

type SpellEffect = SpellMechanics['effects'][number];

interface ResolvedEffect {
  kind: SpellEffect['kind'];
  /** Null on healing. */
  damageType: Extract<SpellEffect, { kind: 'damage' }>['damageType'] | null;
  /** The line at this cast, in the engine's canonical text, without the ability modifier. */
  formula: string;
  /** The spellcasting ability modifier is still to be added, once. */
  addAbility: boolean;
}

export interface ResolvedSpell extends Pick<SpellMechanics, 'attack' | 'save' | 'partial'> {
  /** How many times the attack and the lines are rolled, each on its own: darts, rays, beams. */
  projectiles: number;
  effects: ResolvedEffect[];
  repeats: boolean;
}

type CharacterGrowth<T> = { by: 'character'; at: { '5': T; '11': T; '17': T } };

function atCharacterLevel<T>(base: T, { at }: CharacterGrowth<T>, characterLevel: number): T {
  if (characterLevel >= 17) return at['17'];
  if (characterLevel >= 11) return at['11'];
  return characterLevel >= 5 ? at['5'] : base;
}

/** `base` plus `times` × `add`, dice of the same faces together: 8d6 and 2 × 1d6 → 10d6. */
export function plus(base: string, add: string, times: number): string {
  const terms = parse(base, { tags: [] }).terms.map((term): Term => ({ ...term }));
  if (times === 0) return format({ terms });
  for (const term of parse(add, { tags: [] }).terms) {
    if (term.kind === 'dice') {
      const same = terms.find((t) => t.kind === 'dice' && t.faces === term.faces);
      if (same?.kind === 'dice') same.count += term.count * times;
      else terms.push({ ...term, count: term.count * times });
    } else if (term.kind === 'number') {
      const same = terms.find((t) => t.kind === 'number');
      if (same?.kind === 'number') same.value += term.value * times;
      else terms.push({ ...term, value: term.value * times });
    }
  }
  return format({ terms });
}

/** The attack, save and lines of a spell as it is cast, every line already grown. */
export function resolveSpellMechanics(mechanics: SpellMechanics, cast: SpellCast): ResolvedSpell {
  const { spellLevel, slotLevel = spellLevel, characterLevel } = cast;
  if (![spellLevel, slotLevel, characterLevel].every(Number.isInteger) || characterLevel < 1) {
    throw new RangeError(`not levels: ${spellLevel}, ${slotLevel}, ${characterLevel}`);
  }
  if (
    spellLevel < 0 ||
    (spellLevel === 0 ? slotLevel !== 0 : slotLevel < spellLevel || slotLevel > 9)
  ) {
    throw new RangeError(
      `a level ${spellLevel} spell can't be cast with a level ${slotLevel} slot`,
    );
  }
  const stepsOf = (every: number) => Math.floor((slotLevel - spellLevel) / every);
  const formulaOf = ({ formula, scaling }: SpellEffect) => {
    if (!scaling) return plus(formula, formula, 0);
    return scaling.by === 'slot'
      ? plus(formula, scaling.add, stepsOf(scaling.every))
      : plus(atCharacterLevel(formula, scaling, characterLevel), formula, 0);
  };
  const countOf = ({ count, scaling }: NonNullable<SpellMechanics['projectiles']>) => {
    if (!scaling) return count;
    return scaling.by === 'slot'
      ? count + scaling.add * stepsOf(scaling.every)
      : atCharacterLevel(count, scaling, characterLevel);
  };
  const { attack, save, projectiles, partial } = mechanics;
  return {
    ...(attack && { attack }),
    ...(save && { save }),
    projectiles: projectiles ? countOf(projectiles) : 1,
    effects: mechanics.effects.map((effect) => ({
      kind: effect.kind,
      damageType: effect.kind === 'damage' ? effect.damageType : null,
      formula: formulaOf(effect),
      addAbility: effect.addAbility === true,
    })),
    repeats: mechanics.repeats === true,
    ...(partial && { partial }),
  };
}
