import type { Edition } from '@shared/systems/dnd5e/content/editions';
import type { SpellMechanics } from '@shared/systems/dnd5e/content/spell-mechanics.schema';

export interface CharacterSpellRelation {
  id: string;
  edition: Edition;
  /** The description isn't in the requested language yet and shows in English. */
  untranslated: boolean;
  name: string;
  level: number;
  school: string;
  isPrepared: boolean;
  createdAt?: string;
  components?: string[];
  concentration?: boolean;
  ritual?: boolean;
  materialCost?: number;
  isScaling?: boolean;
  description?: string;
  higherLevel?: string | null;
  material?: string | null;
  castingTime?: string | null;
  castingValue?: number | null;
  extraCastingTimes: { castingTime: string; castingValue: number }[];
  trigger: string | null;
  durationUnit?: string | null;
  durationValue?: number | null;
  rangeUnit?: string | null;
  rangeValue?: number | null;
  damageType?: string | null;
  spellCategory?: string;
  bgStyleId?: string | null;
  /** Attack or save, damage and healing as data (R401): an SRD spell's, or a valid homebrew one's. */
  mechanics?: SpellMechanics;
  /** Classes whose list the spell is on (the search uses it; homebrew: the ones its author chose). */
  classes?: string[];
  /**
   * Made by someone (the key is `dnd5e:homebrew:spell:<uuid>`), not from a book: when it last
   * changed (the author's edits reach every sheet of theirs) and whether the author archived it.
   */
  homebrew?: {
    updatedAt: string;
    archived: boolean;
    /** The SRD book its description's tags (`{@condition prone}`) link to: the spell's edition. */
    rulesSource?: string;
    /** The saved data no longer passes the schema: shown with what still checks, never rolled. */
    invalid?: true;
    /**
     * Damaged entry only: the parts of its saved mechanics that still check, for the edit form.
     * Never rolled nor summarized: the spell's own `mechanics` is left out.
     */
    salvagedMechanics?: SpellMechanics;
    /** Damaged entry only: part of the saved mechanics couldn't be read at all. */
    mechanicsLost?: true;
  };
}

/** A spell in a character's spellbook: the content key it points to, e.g. `dnd5e:srd-5.1:spell:fireball`. */
export interface CharacterSpellLink {
  ref: string;
  isPrepared: boolean;
  createdAt?: string;
}

export interface CharacterSpellRepo {
  findByCharacterId(characterId: string): Promise<CharacterSpellLink[]>;
  learn(characterId: string, ref: string): Promise<void>;
  forget(characterId: string, ref: string): Promise<void>;
  /** False when the spell isn't in the spellbook (forgotten on another device). */
  togglePrepared(characterId: string, ref: string, isPrepared: boolean): Promise<boolean>;
}

/** Where the spells themselves come from (the content catalog). */
export interface SpellLookup {
  findByKeys(
    keys: string[],
    locale?: string,
  ): Promise<Omit<CharacterSpellRelation, 'isPrepared' | 'createdAt'>[]>;
  /**
   * The lookup as one character's sheet sees it: homebrew read through that sheet (whoever may read
   * it: its owner, the GM of a table it is at), not through the signed-in person's library.
   */
  onCharacter?(characterId: string): SpellLookup;
}

/** The spell lookup for one character's sheet: scoped to it when the lookup can be. */
export const spellsOf = (spells: SpellLookup, characterId: string): SpellLookup =>
  spells.onCharacter?.(characterId) ?? spells;
