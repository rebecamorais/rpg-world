import type { Edition } from '@shared/systems/dnd5e/content/editions';
import type { SpellMechanics } from '@shared/systems/dnd5e/content/spell-mechanics.schema';

export interface SpellDto {
  /** Stable content key, e.g. `dnd5e:srd-5.1:spell:fireball`. */
  id: string;
  edition: Edition;
  /** The description isn't in the requested language yet and shows in English. */
  untranslated: boolean;
  name: string;
  level: number;
  school: string;
  classes: string[];
  components: string[];
  durationUnit?: string | null;
  durationValue?: number | null;
  rangeUnit?: string | null;
  rangeValue?: number | null;
  castingTime?: string | null;
  castingValue?: number | null;
  /** Other ways to cast it (Plant Growth: 1 action, or 8 hours). */
  extraCastingTimes: { castingTime: string; castingValue: number }[];
  /** When a reaction or bonus action is taken ("which you take when…"). */
  trigger: string | null;
  concentration?: boolean;
  ritual?: boolean;
  materialCost?: number;
  isScaling?: boolean;
  description?: string;
  higherLevel?: string | null;
  material?: string | null;
  damageType?: 'fire' | 'lightning' | 'acid' | 'cold' | 'necrotic' | 'radiant' | 'force' | string;
  spellCategory?: string;
  bgStyleId?: string | null;
  /** Attack or save, damage and healing as data (R401): an SRD spell's, or a valid homebrew one's. */
  mechanics?: SpellMechanics;
  /** Conditions the text mentions, as content keys of the spell's own book. */
  conditions: string[];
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

export interface FindSpellsParams {
  locale?: string;
  page?: number;
  limit?: number;
  search?: string;
  level?: number;
  school?: string;
  class?: string;
  damageType?: string;
  edition?: Edition;
  /** Short condition id (`prone`): spells that mention it, in any book. */
  condition?: string;
}

export interface PaginatedSpells {
  data: SpellDto[];
  total: number;
}

export interface SpellsRepo {
  findAll(params?: FindSpellsParams): Promise<PaginatedSpells>;
  /** The spells with these keys, in the same order; unknown keys are left out. */
  findByKeys(keys: string[], locale?: string): Promise<SpellDto[]>;
}
