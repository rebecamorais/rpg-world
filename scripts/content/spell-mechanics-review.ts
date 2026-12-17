import type { SpellMechanics } from '@shared/systems/dnd5e/content/spell-mechanics.schema';

import type { SpellSourceId } from './spell-mechanics';

/** What a person read in the SRD PDF that the repeated wording alone doesn't say. */
export interface SpellReview {
  /** The same attack or save, with the same numbers, is made again later (a later turn, an area entered). */
  repeats?: true;
  /** Numbers of the spell that the block leaves out, by why. */
  partial?: SpellMechanics['partial'];
  /** The text's first damage is not at the cast: the block has only the attack or the save. */
  nothingAtCast?: true;
  /** A successful save still does something other than half damage. */
  onSuccess?: 'other';
  /** The save in the text comes later, to end the effect of the attack's hit. */
  laterSave?: true;
  /** Dice of the text that are not damage or healing (Bane's 1d4 penalty): nothing is missing. */
  otherDice?: readonly string[];
}

/** By source and spell id, read in the PDF of that edition on 2026-12-16 (page in the coverage file). */
export const SPELL_REVIEW: Readonly<Record<SpellSourceId, Readonly<Record<string, SpellReview>>>> =
  {
    'srd-5.1': {
      // 2d4 at the end of its next turn; half the initial damage on a miss
      'acid-arrow': { partial: ['later-effect', 'conditional-effect'] },
      'arcane-sword': { repeats: true },
      // One of the curses: 1d8 necrotic on your attacks and spells
      'bestow-curse': { nothingAtCast: true, partial: ['conditional-effect'] },
      // Maximum damage to a plant
      blight: { partial: ['conditional-effect'] },
      // 1d10 more in a storm
      'call-lightning': { repeats: true, partial: ['conditional-effect'] },
      // 1d4 more or less on the target's weapon attacks
      'enlarge-reduce': { nothingAtCast: true, partial: ['conditional-effect'] },
      eyebite: { repeats: true },
      // "the fire damage or the radiant damage (your choice) increases by 1d6"
      'flame-strike': { partial: ['upcast-choice'] },
      // 5d10 psychic when it acts against your instructions
      geas: { nothingAtCast: true, partial: ['later-effect'] },
      grease: { repeats: true },
      'incendiary-cloud': { repeats: true },
      'insect-plague': { repeats: true },
      // 4d10 psychic at the end of each of its turns, on another save
      'phantasmal-killer': { nothingAtCast: true, partial: ['later-effect'] },
      'ray-of-enfeeblement': { laterSave: true },
      // 1 hit point at the start of each of its turns
      regenerate: { partial: ['later-effect'] },
      'spiritual-weapon': { repeats: true },
      // Other damage each round it is kept up
      'storm-of-vengeance': { partial: ['later-effect'] },
      sunbeam: { repeats: true },
      // Half the necrotic damage dealt
      'vampiric-touch': { repeats: true, partial: ['derived-healing'] },
      // The same damage near or inside the wall, without a save
      'wall-of-fire': { partial: ['later-effect'] },
      // The frigid air: 5d6, its own save and growth
      'wall-of-ice': { partial: ['later-effect'] },
      // 7d8 slashing (not piercing) when entered
      'wall-of-thorns': { partial: ['later-effect'] },
      weird: { nothingAtCast: true, partial: ['later-effect'] },
    },
    'srd-5.2': {
      'acid-arrow': { partial: ['later-effect', 'conditional-effect'] },
      'arcane-sword': { repeats: true },
      bane: { otherDice: ['1d4'] },
      'bestow-curse': { nothingAtCast: true, partial: ['conditional-effect'] },
      'black-tentacles': { repeats: true },
      'blade-barrier': { repeats: true },
      'call-lightning': { repeats: true, partial: ['conditional-effect'] },
      cloudkill: { repeats: true },
      // What the target does each turn, and in which direction
      confusion: { otherDice: ['1d10', '1d4'] },
      'conjure-fey': { repeats: true },
      // Damage to structures and from the ones that collapse
      earthquake: { nothingAtCast: true, repeats: true, partial: ['conditional-effect'] },
      'enlarge-reduce': { nothingAtCast: true, partial: ['conditional-effect'] },
      // 1d6 piercing at the start of each of its turns, growing by slot
      'ensnaring-strike': { nothingAtCast: true, partial: ['later-effect'] },
      eyebite: { repeats: true },
      // "On a successful save, its Speed is 0 until the start of your next turn."
      'flesh-to-stone': { onSuccess: 'other' },
      geas: { nothingAtCast: true, partial: ['later-effect'] },
      grease: { repeats: true },
      'gust-of-wind': { repeats: true },
      'incendiary-cloud': { repeats: true },
      'insect-plague': { repeats: true },
      // "On a successful save, the target dances comically until the end of its next turn"
      'irresistible-dance': { onSuccess: 'other' },
      moonbeam: { repeats: true },
      // 2d8 psychic on each of your turns
      'phantasmal-force': { nothingAtCast: true, partial: ['later-effect'] },
      // The damage again at the end of each of its turns, with no half on a success
      'phantasmal-killer': { partial: ['later-effect'] },
      // Disadvantage on the next attack on a success; 1d8 off its damage rolls on a failure
      'ray-of-enfeeblement': { onSuccess: 'other', partial: ['conditional-effect'] },
      regenerate: { partial: ['later-effect'] },
      'spiritual-weapon': { repeats: true },
      'storm-of-vengeance': { partial: ['later-effect'] },
      sunbeam: { repeats: true },
      telekinesis: { repeats: true },
      // 5d10 when it moves, falling by 1d10 each round, with no half on a success
      tsunami: { partial: ['later-effect'] },
      'vampiric-touch': { repeats: true, partial: ['derived-healing'] },
      // 5d4 more at the end of its next turn
      'vitriolic-sphere': { partial: ['later-effect'] },
      'wall-of-fire': { partial: ['later-effect'] },
      'wall-of-ice': { partial: ['later-effect'] },
      'wall-of-thorns': { partial: ['later-effect'] },
      // 5d10 at the end of each of its turns
      weird: { partial: ['later-effect'] },
    },
  };
