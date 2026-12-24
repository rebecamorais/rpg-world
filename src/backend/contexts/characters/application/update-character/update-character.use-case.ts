import { applyUpdates } from '@backend/shared/application/apply-updates';
import { isFileIn } from '@backend/shared/application/remove-replaced-asset';
import { AVATAR_BUCKET } from '@backend/shared/domain/avatar';
import { StorageRepository } from '@backend/shared/domain/storage.repo';

import {
  type SavedAction,
  validateSavedActions,
} from '@shared/systems/dnd5e/actions/saved-actions';
import { acceptedSelections, tracksPicksIn } from '@shared/systems/dnd5e/class-choices';
import {
  type ClassLevel,
  classesOf,
  separateLevels,
  totalLevel,
} from '@shared/systems/dnd5e/class-levels';
import type { ResourceState } from '@shared/systems/dnd5e/class-resources';
import { ATTRIBUTE_KEYS, SKILL_KEYS } from '@shared/systems/dnd5e/constants';
import type { Edition } from '@shared/systems/dnd5e/content/editions';
import { type HitDice, type LegacyHitDice, readHitDice } from '@shared/systems/dnd5e/hit-dice';
import { proficiencySources, sheetChoices } from '@shared/systems/dnd5e/multiclass-proficiencies';
import { pactContentOf, withoutStalePactWrites } from '@shared/systems/dnd5e/pact-slots';
import { type PlayChanges, applyPlay } from '@shared/systems/dnd5e/play-changes';
import type { SavedProficiencies } from '@shared/systems/dnd5e/proficiencies';

import { CharacterError, CharacterErrorCodes } from '../../domain/CharacterError';
import {
  AttributeKey,
  CharacterSkill,
  DnD5eCharacter,
  SkillKey,
} from '../../domain/entity/DnD5eCharacter';
import { CharacterRepo } from '../../domain/repository';
import { HealthPoints } from '../../domain/value-object/HealthPoints';
import type { ClassLookup } from '../create-character/create-character.use-case';
import { findOwnedCharacter } from '../find-owned-character';
import { removeCharacterSheetBackground } from '../sheet-background/sheet-background-file';
import { removeCharacterAvatar } from '../upload-avatar/character-avatar-file';

export interface CharacterUpdates {
  name?: string;
  avatarUrl?: string;
  sheetBackgroundUrl?: string;
  accentColor?: string;
  class?: string;
  race?: string;
  level?: number;
  ac?: number;
  /** Whether the AC is calculated (FICHA-12). An `ac` sent without it is a number set by hand. */
  acAutomatic?: boolean;
  speed?: number;
  initiative?: number;
  hpCurrent?: number;
  hpMax?: number;
  hpTemp?: number;
  attributes?: Partial<Record<AttributeKey, number>>;
  skills?: Partial<Record<SkillKey, CharacterSkill>>;
  savingThrowProficiencies?: Partial<Record<AttributeKey, boolean>>;
  passivePerception?: number;
  /** The whole map, as the sheet has it (like the saving throws). */
  proficiencies?: SavedProficiencies;
  subclass?: string;
  background?: string;
  alignment?: string;
  xp?: number;
  hitDice?: HitDice | LegacyHitDice;
  deathSaves?: { successes: number; failures: number };
  inspiration?: boolean;
  spellcastingSystem?: 'slots' | 'points';
  spellcastingAbility?: AttributeKey;
  /** A number by hand; `null` removes it and the sheet computes its own again (FICHA-11). */
  spellSaveDc?: number | null;
  spellAttackBonus?: number | null;
  spellSlots?: Record<string, { max: number; used: number }>;
  spellPoints?: { max: number; current: number };
  edition?: Edition;
  resources?: Record<string, ResourceState>;
  /** Picks for the sheet's class's choices, by the choice's identity; merged choice by choice. */
  classChoices?: Record<string, string[]>;
  /** The level in each class, as a whole; `null` goes back to one level for everything. */
  classLevels?: ClassLevel[] | null;
  /** The whole list of dismissed choices, as the sheet has it. */
  dismissedChoices?: string[];
  /** The whole list of saved actions, as the sheet has it; every formula is checked. */
  actions?: SavedAction[];
  /** The whole list of hidden generated actions. */
  hiddenActions?: string[];
}

const MAX_RESOURCES = 200;
const SKILLS = new Set<string>(SKILL_KEYS);

// The save is a compare-and-set on the row: when another write lands between the read and the
// write (often game state, like the GM's damage), it reads again and reapplies, a few times
const MAX_ATTEMPTS = 3;

// Campos copiados diretamente. Qualquer chave fora desta lista (id, ownerUsername, system...)
// é ignorada para impedir mass-assignment vindo do cliente.
const SIMPLE_FIELDS = [
  'name',
  'avatarUrl',
  'sheetBackgroundUrl',
  'accentColor',
  'class',
  'race',
  'ac',
  'speed',
  'initiative',
  'hpTemp',
  'passivePerception',
  'proficiencies',
  'subclass',
  'background',
  'alignment',
  'xp',
  'deathSaves',
  'inspiration',
  'spellcastingSystem',
  'spellcastingAbility',
  'spellSlots',
  'spellPoints',
  'edition',
] as const satisfies readonly (keyof CharacterUpdates & keyof DnD5eCharacter)[];

type SimpleField = (typeof SIMPLE_FIELDS)[number];

const pickSimpleUpdates = (updates: CharacterUpdates): Partial<Pick<DnD5eCharacter, SimpleField>> =>
  Object.fromEntries(
    SIMPLE_FIELDS.filter((key) => Object.hasOwn(updates, key)).map((key) => [key, updates[key]]),
  );

export class UpdateCharacterUseCase {
  constructor(
    private repository: CharacterRepo,
    private readonly storageRepository?: StorageRepository,
    private readonly classes?: ClassLookup,
    /** Path in `bucket` of a URL on this environment's asset host, or null (`ownAssetPath`). */
    private readonly ownAssetPath: (url: string, bucket: string) => string | null = () => null,
  ) {}

  /**
   * Applies `updates` on top of the stored character. With `revision` (the one the client last
   * saw), a sheet whose draft fields changed since is a conflict (409 with the current revision)
   * and nothing is written; game state (HP, spent slots...) does not move the revision, so it
   * never conflicts. Without it (the app published before revisions), the changes go on top of
   * whatever is there now.
   * `play` is what a tap during play spends (CONC-D1): only its counts change, on the sheet as it
   * is stored, after `updates`.
   */
  async execute({
    id,
    ownerUsername,
    updates,
    play,
    revision,
  }: {
    id: string;
    ownerUsername: string;
    updates: CharacterUpdates;
    play?: PlayChanges;
    revision?: number;
  }): Promise<DnD5eCharacter> {
    // Before anything is applied: a formula the dice engine would refuse is never saved
    if (updates.actions) {
      const problem = validateSavedActions(updates.actions);
      if (problem) {
        // `diceCode`, not `code`: the body's `code` is the conflict's (409)
        const { code, ...where } = problem;
        throw new CharacterError(CharacterErrorCodes.ACTION_INVALID, { ...where, diceCode: code });
      }
    }
    for (let attempt = 1; ; attempt++) {
      const character = await this.load(id, ownerUsername);
      if (revision !== undefined && revision !== character.revision) {
        throw conflict(character.revision);
      }

      const previous = { avatarUrl: character.avatarUrl, background: character.sheetBackgroundUrl };
      this.assertOwnImages(character, updates, ownerUsername);
      // Only a save with a revision is known to have started from this sheet
      this.apply(
        character,
        revision === undefined ? this.withoutStaleWrites(character, updates) : updates,
      );

      // Read on each attempt: the write that landed in between may have changed what is around it
      if (play) this.apply(character, applyPlay(character, play) as CharacterUpdates);

      let saved = await this.repository.saveIfUnchanged(character);
      if (!saved && attempt >= MAX_ATTEMPTS) {
        if (revision !== undefined) {
          // Only a client that sent a revision can handle a 409
          const current = await this.repository.findById(id);
          if (!current) throw new CharacterError(CharacterErrorCodes.UPDATE_NOT_FOUND);
          throw conflict(current.revision);
        }
        // The published app has no 409 handling: keep its old last-write-wins save
        await this.repository.save(character);
        // The upsert answers nothing: read back the revision the trigger left
        character.revision = (await this.repository.findById(id))?.revision ?? character.revision;
        saved = true;
      }
      if (!saved) continue;

      await this.removeReplacedFiles(character, updates, previous);
      return character;
    }
  }

  /**
   * Empty (no image), the one it already has, or a file uploaded for this character by whoever is
   * saving: any other URL would show someone else's file, or a tracker, on the sheet. As the
   * profile avatar does (UpdateProfileUseCase). An image saved before this check, sent back as it
   * is, keeps working.
   */
  private assertOwnImages(
    character: DnD5eCharacter,
    { avatarUrl, sheetBackgroundUrl }: CharacterUpdates,
    userId: string,
  ): void {
    const changed = [
      [avatarUrl, character.avatarUrl],
      [sheetBackgroundUrl, character.sheetBackgroundUrl],
    ].filter(([next, current]) => next && next !== current);
    for (const [url] of changed) {
      // The uploads are `<userId>/characters/<characterId>-…` (avatar and background alike)
      const path = this.ownAssetPath(url!, AVATAR_BUCKET);
      if (!path || !isFileIn(path, `${userId}/characters`, `${character.id}-`)) {
        throw new CharacterError(CharacterErrorCodes.IMAGE_INVALID);
      }
    }
  }

  private async load(id: string, ownerUsername: string): Promise<DnD5eCharacter> {
    const character = await findOwnedCharacter(this.repository, id, ownerUsername, 'write', {
      notFound: CharacterErrorCodes.UPDATE_NOT_FOUND,
      forbidden: CharacterErrorCodes.UPDATE_UNAUTHORIZED,
    });

    if (!(character instanceof DnD5eCharacter)) {
      throw new CharacterError(CharacterErrorCodes.UPDATE_SYSTEM_NOT_SUPPORTED);
    }
    return character;
  }

  private apply(character: DnD5eCharacter, updates: CharacterUpdates): void {
    const {
      level,
      hitDice,
      hpCurrent,
      hpMax,
      attributes,
      skills,
      savingThrowProficiencies,
      resources,
      classChoices,
      classLevels,
      dismissedChoices,
      actions,
      hiddenActions,
    } = updates;

    // Aplica atualizações diretas para campos simples
    applyUpdates(character, pickSimpleUpdates(updates));

    // Lógica customizada para campos com regras de negócio
    // A typed AC makes the sheet manual, also from an app that doesn't know the calculated one
    if (updates.acAutomatic !== undefined || updates.ac !== undefined) {
      character.acAutomatic = updates.acAutomatic ? true : undefined;
    }
    if (updates.spellSaveDc !== undefined) {
      character.spellSaveDc = updates.spellSaveDc ?? undefined;
    }
    if (updates.spellAttackBonus !== undefined) {
      character.spellAttackBonus = updates.spellAttackBonus ?? undefined;
    }

    if (level !== undefined) character.level = Math.max(1, level);
    if (classLevels !== undefined) {
      character.classLevels = classLevels ?? undefined;
      // The total is never a number of its own: it follows the classes saved with it
      if (classLevels) character.level = totalLevel(classLevels);
    }

    // A client from before 2026-11 still sends the dice left: the sheet only keeps what was spent,
    // counted at the level being saved
    if (hitDice) character.hitDice = readHitDice(hitDice, character.level);

    if (hpCurrent !== undefined || hpMax !== undefined) {
      const currentHp = hpCurrent !== undefined ? hpCurrent : character.hp.current;
      const maxHp = hpMax !== undefined ? hpMax : character.hp.max;
      character.hp = new HealthPoints(currentHp, maxHp);
    }

    if (attributes) {
      for (const [key, value] of Object.entries(attributes)) {
        character.attributes.set(key as AttributeKey, value as number);
      }
    }

    if (skills) {
      character.skills = { ...character.skills, ...skills };
    }

    if (resources) {
      // Merged key by key. A `custom:` key sent without its box removes it: that is how a box of
      // the player's own is deleted, since a key left out of the update means "unchanged"
      const merged = Object.fromEntries(
        Object.entries({ ...character.resources, ...resources }).filter(
          ([key, state]) => !key.startsWith('custom:') || state.custom,
        ),
      );
      // Class boxes are never deleted, so cap the stored map
      if (Object.keys(merged).length > MAX_RESOURCES) {
        throw new CharacterError(CharacterErrorCodes.RESOURCE_LIMIT);
      }
      character.resources = merged;
    }

    if (savingThrowProficiencies !== undefined) {
      // The whole map, as the sheet has it: an ability left out goes back to following the class
      character.savingThrowProficiencies = { ...savingThrowProficiencies };
    }

    // After the class and the edition: the picks are checked against the ones being saved
    if (classChoices) this.applyClassChoices(character, classChoices);

    if (dismissedChoices) {
      // The whole list, as the sheet has it; each choice once
      character.dismissedChoices = [...new Set(dismissedChoices)];
    }

    // The whole lists, as the sheet has them (checked in execute)
    if (actions) character.actions = actions.map((action) => ({ ...action }));
    if (hiddenActions) character.hiddenActions = [...new Set(hiddenActions)];
  }

  /** See `withoutStalePactWrites`: the D&D rule lives with the pact slots, the classes come from here. */
  private withoutStaleWrites(character: DnD5eCharacter, updates: CharacterUpdates) {
    const { edition } = character;
    const content = edition
      ? pactContentOf(
          classesOf(character).map(({ classId }) =>
            classId ? (this.classes?.resources(edition, classId) ?? null) : null,
          ),
        )
      : null;
    return withoutStalePactWrites(character, updates, content);
  }

  /**
   * Picks for the sheet's classes, checked as on creation (`acceptedSelections`): only their
   * own, each once and up to what it asks for. Merged choice by choice: a choice sent with no
   * valid pick has its picks removed, and the picks of any other class are kept as stored (a sheet
   * that goes back to that class finds them). Picked skills are marked proficient, as on creation;
   * a pick taken out leaves its skill as it is. Without a class to follow, nothing is stored.
   * A sheet from before class picks (no `classChoices` at all) is never touched: what the player
   * filled in by hand stays exactly as it is.
   */
  private applyClassChoices(character: DnD5eCharacter, sent: Record<string, string[]>): void {
    if (!character.classChoices) return;
    // Picks of another edition only: the sheet follows none of this one's, as on the sheet
    if (!character.edition || !tracksPicksIn(character.classChoices, character.edition)) return;
    const { edition } = character;
    // One class is read as saved, by its id, as before
    const classes = separateLevels(character)
      ? classesOf(character)
      : [{ classId: character.class, level: character.level }];
    const scores = Object.fromEntries(
      ATTRIBUTE_KEYS.map((key) => [key, character.attributes.get(key)]),
    ) as Record<AttributeKey, number>;
    const sources = proficiencySources(
      edition,
      classes.map(({ classId, level }) => ({
        content: classId ? (this.classes?.resources(edition, classId) ?? null) : null,
        level,
        // No subclass gives a pick
        subclassId: null,
      })),
      scores,
    );

    const choices = sheetChoices(sources).filter((choice) => Object.hasOwn(sent, choice.key));
    if (choices.length === 0) return;
    const accepted = acceptedSelections(choices, sent);

    const stored = { ...character.classChoices };
    for (const { key } of choices) {
      if (accepted[key]) stored[key] = accepted[key];
      else delete stored[key];
    }
    // Kept even when empty: the key is what marks a sheet that tracks class picks
    character.classChoices = stored;

    const picked = Object.values(accepted)
      .flat()
      .filter((id): id is SkillKey => SKILLS.has(id));
    if (picked.length > 0) {
      character.skills = {
        ...character.skills,
        ...Object.fromEntries(
          picked.map((key) => [key, { ...character.skills?.[key], isProficient: true }]),
        ),
      };
    }
  }

  private async removeReplacedFiles(
    character: DnD5eCharacter,
    updates: CharacterUpdates,
    previous: { avatarUrl?: string; background?: string },
  ): Promise<void> {
    if (this.storageRepository && updates.avatarUrl !== undefined) {
      await removeCharacterAvatar(this.storageRepository, character, previous.avatarUrl);
    }

    if (this.storageRepository && updates.sheetBackgroundUrl !== undefined) {
      await removeCharacterSheetBackground(this.storageRepository, character, previous.background);
    }
  }
}

/** 409 with what the client needs to reload: `{ code: 'conflict', revision }`. */
const conflict = (revision: number) =>
  new CharacterError(CharacterErrorCodes.CONFLICT, { code: 'conflict', revision });
