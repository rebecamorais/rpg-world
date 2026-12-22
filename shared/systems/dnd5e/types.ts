import type { CharacterBase } from '@shared/types/character';

import type { SavedAction } from './actions/saved-actions';
import type { ClassChoiceSelections } from './class-choices';
import type { ClassLevel } from './class-levels';
import type { ResourceState } from './class-resources';
import type { SkillKey } from './constants';
import type { Edition } from './content/editions';
import type { HitDice, LegacyHitDice } from './hit-dice';
import type { SavedProficiencies } from './proficiencies';

export type AttributeKey = 'STR' | 'DEX' | 'CON' | 'INT' | 'WIS' | 'CHA';

export interface CharacterSkill {
  isProficient: boolean;
  expertise?: boolean;
}

interface DnD5eCharacterData {
  race: string;
  class: string;
  subclass?: string;
  level: number;
  background?: string;
  alignment?: string;
  xp?: number;

  hpCurrent: number;
  hpMax: number;
  hpTemp?: number;
  /** The AC typed by hand. Read it through `sheetArmorClass`, which knows when it is in force. */
  ac: number;
  /** The sheet's AC is calculated (FICHA-12). Anything but `true`: `ac` is the AC. */
  acAutomatic?: boolean;
  speed: number;
  initiative: number;

  // A copy cached on the client may still hold the legacy shape: read it with `readHitDice`
  hitDice?: HitDice | LegacyHitDice;
  deathSaves?: { successes: number; failures: number };
  /** Anything but `true`: the character does not have Inspiration. */
  inspiration?: boolean;

  attributes: Record<AttributeKey, number>;
  skills: Partial<Record<SkillKey, CharacterSkill>>;
  /** Only the ones set by hand, on or off; the rest follow the class (see `effectiveSavingThrows`). */
  savingThrowProficiencies: Partial<Record<AttributeKey, boolean>>;
  passivePerception?: number;
  /**
   * Armor, weapons, tools and languages: only what the player added, wrote or turned off; what the
   * class gives is not stored (see `effectiveProficiencies`). Absent on sheets that never changed one.
   */
  proficiencies?: SavedProficiencies;

  spellcastingSystem?: 'slots' | 'points';
  spellcastingAbility?: AttributeKey;
  spellSaveDc?: number;
  spellAttackBonus?: number;
  spellSlots?: Record<string, { max: number; used: number }>;
  spellPoints?: { max: number; current: number };

  // Class resource boxes (Rage, Ki...) and the rules edition they follow
  edition?: Edition;
  resources?: Record<string, ResourceState>;
  /** What the player picked for the class's choices, by the choice's identity (`2014/bard/skills`). */
  classChoices?: ClassChoiceSelections;
  /** The class's choices the player chose to leave open, by the choice's identity. */
  dismissedChoices?: string[];
  /**
   * The level in each class, the initial one first: only once the player sets them apart. `level` is
   * their sum and `class` their text, for whoever doesn't read this (see `class-levels`).
   */
  classLevels?: ClassLevel[];
  /** Actions the person saved; the generated ones (from equipped weapons) are not stored. */
  actions?: SavedAction[];
  /** Generated actions (`gen:` ids) the person hid. */
  hiddenActions?: string[];
  /** The sheet's options (`halfProficiency`...), kept as stored. */
  settings?: Record<string, unknown>;

  // D&D 5e Specific Lore
  personalityTraits?: string;
  ideals?: string;
  bonds?: string;
  flaws?: string;
  alliesAndEnemies?: string;
  organizations?: string;
  treasure?: string;
}

export type DnD5eCharacter = CharacterBase & {
  system: 'dnd5e';
} & DnD5eCharacterData;
