import { z } from 'zod';

import type { CharacterSpellRelation } from '@backend/contexts/characters/domain/repository/character-spell.repo';
import type { SpellDto } from '@backend/contexts/spells/domain/repository/spells.repo';

import { conditionKey } from '@shared/content/content-key';
import { conditionIdsOf } from '@shared/content/tags';
import { DAMAGE_TYPES } from '@shared/systems/dnd5e/content/creature.schema';
import { EDITIONS, editionSource } from '@shared/systems/dnd5e/content/editions';
import {
  MAX_SPELL_EFFECTS,
  type SpellMechanics,
  mechanicsFitLevel,
  spellMechanicsSchema,
} from '@shared/systems/dnd5e/content/spell-mechanics.schema';
import {
  HOMEBREW_SPELL_DESCRIPTION_MAX,
  HOMEBREW_SPELL_HIGHER_LEVEL_MAX,
  HOMEBREW_SPELL_SHORT_TEXT_MAX,
  type HomebrewSpellInput,
  SPELL_CASTING_TIMES,
  SPELL_COMPONENTS,
  SPELL_DURATION_UNITS,
  SPELL_LIST_CLASSES,
  SPELL_RANGE_UNITS,
  SPELL_SCHOOLS,
  homebrewSpellInputSchema,
  homebrewSpellKey,
  parseHomebrewSpellKey,
} from '@shared/systems/dnd5e/homebrew/homebrew-spell';
import { toDbSystem } from '@shared/systems/registry';

import { type HomebrewKind, HomebrewLibrary } from '../application/homebrew-library';
import type { HomebrewEntry, HomebrewEntryRepo } from '../domain/homebrew-entry.repo';

/*
 * Homebrew spells of D&D 5e (docs/plans/2026-12-13-homebrew-magias.md): the person's own spells,
 * kept in `homebrew_entries` and served in the same shape as an SRD spell, so the spellbook, the
 * search and the Grimoire treat them alike. The saved `mechanics` (R401) is served too, for the form
 * and the summary, only when the whole entry checks: what can be read of a damaged one goes to the
 * form apart (`homebrew.salvagedMechanics`), never where a roll would take it. The Battle rolls
 * only from the served block, of an SRD spell or a homebrew one alike (M5).
 */

const SYSTEM = toDbSystem('dnd5e');

/** The Grimoire's backgrounds an SRD spell may have; a homebrew one gets one by its id. */
const BG_STYLES = ['classic-aura', 'dots-space', 'ethereal-glow', 'grid-mesh', 'void-dots'];

/**
 * The entry as a spell. Stored data that no longer passes the schema (a rule tightened later) is
 * still shown, with what can be read, rather than dropping the spell from the sheet.
 */
export function toHomebrewSpellDto(entry: HomebrewEntry): SpellDto {
  const raw = { ...(entry.data as object), name: entry.name };
  const parsed = homebrewSpellInputSchema.safeParse(raw);
  const spell: Partial<HomebrewSpellInput> = parsed.success ? parsed.data : salvage(raw);
  const salvaged = parsed.success
    ? undefined
    : salvageMechanics((raw as { mechanics?: unknown }).mechanics);
  const edition = spell.edition === '2014' ? '2014' : '2024';
  const source = editionSource(edition);
  const bg = BG_STYLES[parseInt(entry.id.slice(0, 2), 16) % BG_STYLES.length];
  return {
    id: homebrewSpellKey(entry.id),
    edition,
    untranslated: false,
    name: entry.name,
    level: typeof spell.level === 'number' ? spell.level : 0,
    school: spell.school ?? 'evocation',
    classes: Array.isArray(spell.classes) ? [...spell.classes] : [],
    components: Array.isArray(spell.components) ? [...spell.components] : [],
    castingTime: spell.castingTime ?? null,
    castingValue: spell.castingValue ?? null,
    extraCastingTimes: [],
    trigger: spell.trigger ?? null,
    rangeUnit: spell.rangeUnit ?? null,
    rangeValue: spell.rangeValue ?? null,
    durationUnit: spell.durationUnit ?? null,
    durationValue: spell.durationValue ?? null,
    concentration: spell.concentration ?? false,
    ritual: spell.ritual ?? false,
    materialCost: 0,
    isScaling: Boolean(spell.higherLevel),
    description: spell.description ?? '',
    higherLevel: spell.higherLevel ?? null,
    material: spell.material ?? null,
    damageType: spell.damageType ?? undefined,
    // Only from a valid entry: a damaged block, or one whose level is lost, would give wrong numbers
    ...(parsed.success && parsed.data.mechanics && { mechanics: parsed.data.mechanics }),
    bgStyleId: bg,
    conditions: conditionIdsOf(spell.description, spell.higherLevel).map((id) =>
      conditionKey(source, id),
    ),
    homebrew: {
      updatedAt: entry.updatedAt,
      archived: entry.archivedAt !== null,
      rulesSource: source,
      ...(!parsed.success && { invalid: true as const }),
      ...(spell.level === undefined && { levelUnknown: true as const }),
      ...(salvaged?.mechanics && { salvagedMechanics: salvaged.mechanics }),
      ...(salvaged?.lost && { mechanicsLost: true as const }),
    },
  };
}

const oneOf = <T extends string>(values: readonly T[], value: unknown): T | undefined =>
  values.includes(value as T) ? (value as T) : undefined;
const textOf = (value: unknown, max: number) =>
  typeof value === 'string' && value.trim() ? value.slice(0, max) : undefined;
const countOf = (value: unknown, min: number, max: number) =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max
    ? (value as number)
    : undefined;

/**
 * What can be read of stored data that fails the schema (a rule tightened later, or a write that
 * skipped the app): each field only when it has the right type and words, the rest left out, so a
 * bad entry shows as a plain spell and never breaks the spellbook it is on (review of 13/12).
 */
function salvage(raw: Record<string, unknown>): Partial<HomebrewSpellInput> {
  const list = <T extends string>(values: readonly T[], value: unknown) =>
    Array.isArray(value) ? [...new Set(value.filter((v): v is T => values.includes(v as T)))] : [];
  return {
    edition: oneOf(EDITIONS, raw.edition),
    level: countOf(raw.level, 0, 9),
    school: oneOf(SPELL_SCHOOLS, raw.school),
    classes: list(SPELL_LIST_CLASSES, raw.classes),
    components: list(SPELL_COMPONENTS, raw.components),
    material: textOf(raw.material, HOMEBREW_SPELL_SHORT_TEXT_MAX),
    castingTime: oneOf(SPELL_CASTING_TIMES, raw.castingTime),
    castingValue: countOf(raw.castingValue, 1, 1000),
    trigger: textOf(raw.trigger, HOMEBREW_SPELL_SHORT_TEXT_MAX),
    rangeUnit: oneOf(SPELL_RANGE_UNITS, raw.rangeUnit),
    rangeValue: countOf(raw.rangeValue, 1, 100_000),
    durationUnit: oneOf(SPELL_DURATION_UNITS, raw.durationUnit),
    durationValue: countOf(raw.durationValue, 1, 1000),
    concentration: raw.concentration === true,
    ritual: raw.ritual === true,
    damageType: oneOf(DAMAGE_TYPES, raw.damageType),
    description: textOf(raw.description, HOMEBREW_SPELL_DESCRIPTION_MAX),
    higherLevel: textOf(raw.higherLevel, HOMEBREW_SPELL_HIGHER_LEVEL_MAX),
  };
}

/**
 * For the edit form of a damaged entry: the block as it is when it checks on its own (what is
 * damaged is another field, or its growth no longer fits the level), or the parts of it that do,
 * and whether anything saved was left out. The parts can contradict each other (half the damage,
 * with the damage line lost): the form says so. Never served as the spell's `mechanics`.
 */
function salvageMechanics(value: unknown): { mechanics?: SpellMechanics; lost: boolean } {
  if (value === undefined || value === null) return { lost: false };
  const whole = spellMechanicsSchema.safeParse(value);
  if (whole.success) return { mechanics: whole.data, lost: false };
  if (typeof value !== 'object') return { lost: true };
  const raw = value as Record<string, unknown>;
  const { shape } = spellMechanicsSchema;
  const read = <T>(schema: z.ZodType<T>, part: unknown) => schema.safeParse(part).data;
  const attack = read(shape.attack, raw.attack);
  const save = attack ? undefined : read(shape.save, raw.save);
  const lines = Array.isArray(raw.effects) ? raw.effects : [];
  const effects = lines
    .flatMap((line) => read(shape.effects.element, line) ?? [])
    .slice(0, MAX_SPELL_EFFECTS);
  if (!attack && !save && effects.length === 0) return { lost: true };
  const projectiles = read(shape.projectiles, raw.projectiles);
  const repeats = read(shape.repeats, raw.repeats);
  const partial = read(shape.partial, raw.partial);
  return {
    mechanics: {
      ...(attack && { attack }),
      ...(save && { save }),
      ...(projectiles && { projectiles }),
      effects,
      ...(repeats && { repeats }),
      ...(partial && { partial }),
    },
    lost: true,
  };
}

/** D&D 5e spells, for the shared homebrew library. */
const SPELL_KIND: HomebrewKind<HomebrewSpellInput, SpellDto> = {
  system: SYSTEM,
  type: 'spell',
  input: homebrewSpellInputSchema,
  parseKey: parseHomebrewSpellKey,
  toDto: toHomebrewSpellDto,
};

/** The person's homebrew spells: create, edit (with the version it loaded), archive, read by key. */
export class HomebrewSpells extends HomebrewLibrary<HomebrewSpellInput, SpellDto> {
  constructor(repo: HomebrewEntryRepo) {
    super(repo, SPELL_KIND);
  }

  override async create(ownerId: string, input: unknown): Promise<SpellDto> {
    return super.create(ownerId, withoutNullMechanics(input));
  }

  /**
   * `mechanics` in an edit: a block replaces the saved one, and `null` takes it out. A tab opened
   * before the form had it (M6) doesn't mention it: the saved one stays, unless the spell's new
   * level no longer fits it.
   */
  override async update(ownerId: string, id: string, input: unknown): Promise<SpellDto> {
    const sent = (input ?? {}) as Partial<HomebrewSpellInput>;
    if ('mechanics' in sent) return super.update(ownerId, id, withoutNullMechanics(sent));
    const [current] = await this.repo.findByIds([id]);
    const saved = spellMechanicsSchema.safeParse(
      (current?.data as { mechanics?: unknown } | undefined)?.mechanics,
    );
    const keeps = saved.success && mechanicsFitLevel(saved.data, Number(sent.level));
    // Can't make a valid edit fail: `mechanicsFitLevel` is the only rule between it and other fields
    return super.update(ownerId, id, keeps ? { ...sent, mechanics: saved.data } : input);
  }
}

/** A spell without mechanics has no such field saved, like the ones from before it existed. */
function withoutNullMechanics(input: unknown): unknown {
  const { mechanics, ...rest } = (input ?? {}) as { mechanics?: unknown };
  return mechanics === null ? rest : input;
}

type SpellRow = Omit<CharacterSpellRelation, 'isPrepared' | 'createdAt'>;

/**
 * The SRD spells and the person's homebrew as one lookup, for the spellbook: a homebrew key is read
 * through RLS (the signed-in person's library) or, on a sheet, through that sheet (whoever may read
 * it: its owner, the GM of a table it is at); any other key from the files.
 */
export class SpellsWithHomebrew {
  constructor(
    private readonly srd: { findByKeys(keys: string[], locale?: string): Promise<SpellRow[]> },
    private readonly homebrew: Pick<HomebrewSpells, 'findByKeys' | 'findOnCharacter'>,
    /** Set: the homebrew is the one this character's spellbook has, not the person's library. */
    private readonly characterId?: string,
  ) {}

  onCharacter(characterId: string): SpellsWithHomebrew {
    return new SpellsWithHomebrew(this.srd, this.homebrew, characterId);
  }

  /** The known spells, in the order of `keys`; unknown keys are skipped. */
  async findByKeys(keys: string[], locale?: string): Promise<SpellRow[]> {
    const own = keys.filter((key) => parseHomebrewSpellKey(key));
    const [srd, homebrew] = await Promise.all([
      this.srd.findByKeys(
        keys.filter((key) => !parseHomebrewSpellKey(key)),
        locale,
      ),
      own.length === 0
        ? []
        : this.characterId
          ? this.homebrew.findOnCharacter(this.characterId, own)
          : this.homebrew.findByKeys(own),
    ]);
    const byKey = new Map<string, SpellRow>(
      [...srd, ...homebrew].map((spell) => [spell.id, spell]),
    );
    return keys.flatMap((key) => byKey.get(key) ?? []);
  }
}

/** The body of the spell routes: the system's own schema (routes don't import the system). */
export { homebrewSpellInputSchema };

/** The edit route's body: the spell, and the `updatedAt` of the version the form loaded. */
export const homebrewSpellUpdateSchema = homebrewSpellInputSchema.extend({
  // A timestamp, as the database sent it: compared there as one, so anything else is a 400
  updatedAt: z.iso.datetime({ offset: true }),
});
