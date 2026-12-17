import type { Edition } from '@shared/systems/dnd5e/content/editions';
import type { SpellMechanics } from '@shared/systems/dnd5e/content/spell-mechanics.schema';

export enum SpellSchool {
  ABJURATION = 'abjuration',
  CONJURATION = 'conjuration',
  DIVINATION = 'divination',
  ENCHANTMENT = 'enchantment',
  EVOCATION = 'evocation',
  ILLUSION = 'illusion',
  NECROMANCY = 'necromancy',
  TRANSMUTATION = 'transmutation',
}

export enum CharacterClass {
  BARBARIAN = 'barbarian',
  BARD = 'bard',
  CLERIC = 'cleric',
  DRUID = 'druid',
  FIGHTER = 'fighter',
  MONK = 'monk',
  PALADIN = 'paladin',
  RANGER = 'ranger',
  ROGUE = 'rogue',
  SORCERER = 'sorcerer',
  WARLOCK = 'warlock',
  WIZARD = 'wizard',
}

export interface Spell {
  id: string;
  edition?: Edition;
  /** The description isn't in the app's language yet and shows in English. */
  untranslated?: boolean;
  name: string;
  level: number;
  school: SpellSchool | string;
  classes?: (CharacterClass | string)[];
  components?: string[];
  description?: string;
  higherLevel?: string | null;
  material?: string | null;
  concentration?: boolean;
  ritual?: boolean;
  materialCost?: number;
  isScaling?: boolean;
  castingTime?: string | null;
  castingValue?: number | null;
  /** Other ways to cast it (Plant Growth: 1 action, or 8 hours). */
  extraCastingTimes?: { castingTime: string; castingValue: number }[];
  /** When a reaction or bonus action is taken ("which you take when…"). */
  trigger?: string | null;
  durationUnit?: string | null;
  durationValue?: number | null;
  rangeUnit?: string | null;
  rangeValue?: number | null;
  damageType?: string | null;
  spellCategory?: string;
  bgStyleId?: string | null;
  /** Attack or save, damage and healing as data (R401). Only a homebrew spell's is served so far. */
  mechanics?: SpellMechanics;
  /** Condition keys the spell text mentions. */
  conditions?: string[];
  isPrepared?: boolean;
  /**
   * Made by someone (the key is `dnd5e:homebrew:spell:<uuid>`), not from a book: when it last
   * changed (the author's edits reach every sheet of theirs) and whether the author archived it.
   */
  homebrew?: {
    updatedAt: string;
    archived: boolean;
    /** The SRD book its description's tags (`{@condition prone}`) link to: the spell's edition. */
    rulesSource?: string;
    /**
     * The saved data no longer passes the schema (written straight through the Data API, or an
     * older shape): the spell shows with only the fields that still check, and nothing rolls from it.
     */
    invalid?: true;
    /** Part of the damage: the saved level can't be read, and `level: 0` is only a placeholder. */
    levelUnknown?: true;
    /**
     * Damaged entry only: the parts of its saved mechanics that still check, for the edit form.
     * Never rolled nor summarized: the spell's own `mechanics` is left out.
     */
    salvagedMechanics?: SpellMechanics;
    /** Damaged entry only: part of the saved mechanics couldn't be read at all. */
    mechanicsLost?: true;
  };
}
