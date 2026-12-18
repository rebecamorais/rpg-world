import { z } from 'zod';

import { HomebrewError, HomebrewErrorCodes } from '../domain/HomebrewError';
import type { HomebrewEntry, HomebrewEntryRepo } from '../domain/homebrew-entry.repo';

/**
 * One kind of homebrew of one system (D&D 5e items, D&D 5e spells): how its input is validated,
 * how its key is read, and how an entry becomes the same DTO the official content has. The kind is
 * the only system-specific part; the library below is the same for all.
 */
export interface HomebrewKind<Input extends { name: string }, Dto> {
  /** The registry's database value, `dnd_5e`. */
  system: string;
  type: HomebrewEntry['type'];
  /** The system's own schema for this kind: strict, the same on the form and here. */
  input: z.ZodType<Input>;
  /** The entry id of a key of this kind, or null for any other key. */
  parseKey(key: string): string | null;
  toDto(entry: HomebrewEntry): Dto;
}

// The version the form loaded, as the database sent it: compared there as a timestamp, so
// anything else is refused here, not by the database (a 500). The edit routes check the same
const updatedAtSchema = z.iso.datetime({ offset: true }).optional();

/**
 * A person's homebrew of one kind (plan 2026-10-15-conteudo-e-homebrew, step 4): private to them
 * (RLS), archived instead of deleted, one live version for the author's own sheets (D5), and read
 * through a sheet by whoever may read that sheet, never as a whole library.
 */
export class HomebrewLibrary<Input extends { name: string }, Dto> {
  constructor(
    protected readonly repo: HomebrewEntryRepo,
    protected readonly kind: HomebrewKind<Input, Dto>,
  ) {}

  /** The person's entries, newest change first; the archived ones only when asked. */
  async list(ownerId: string, includeArchived = false): Promise<Dto[]> {
    const entries = await this.repo.listOwn(ownerId, this.kind.system, this.kind.type, {
      includeArchived,
    });
    return entries.map((entry) => this.kind.toDto(entry));
  }

  async create(ownerId: string, input: unknown): Promise<Dto> {
    const valid = this.kind.input.parse(input);
    const entry = await this.repo.create(ownerId, {
      system: this.kind.system,
      type: this.kind.type,
      ...toStored(valid),
    });
    return this.kind.toDto(entry);
  }

  /**
   * The author's edit reaches every sheet of theirs that uses the entry (D5: live for private
   * content). With `updatedAt` (the version the form loaded), an entry changed since is not
   * overwritten.
   */
  async update(ownerId: string, id: string, input: unknown): Promise<Dto> {
    const { updatedAt: rawUpdatedAt, ...rest } = (input ?? {}) as { updatedAt?: unknown };
    const updatedAt = updatedAtSchema.parse(rawUpdatedAt);
    const valid = this.kind.input.parse(rest);
    const entry = await this.repo.update(ownerId, this.kind, id, toStored(valid), updatedAt);
    if (entry && this.isOwnKind(entry)) return this.kind.toDto(entry);
    const [current] = updatedAt ? await this.repo.findByIds([id]) : [];
    const stale =
      current &&
      current.ownerId === ownerId &&
      current.archivedAt === null &&
      this.isOwnKind(current);
    throw new HomebrewError(stale ? HomebrewErrorCodes.STALE : HomebrewErrorCodes.NOT_FOUND);
  }

  /** "Delete": the sheets that already use it keep it, it leaves the lists. */
  async archive(ownerId: string, id: string): Promise<void> {
    const entry = await this.repo.archive(ownerId, this.kind, id);
    if (!entry) throw new HomebrewError(HomebrewErrorCodes.NOT_FOUND);
  }

  /** The entries among `keys` in the signed-in person's library; other keys are skipped. */
  async findByKeys(keys: string[]): Promise<Dto[]> {
    return this.resolve(keys, (ids) => this.repo.findByIds(ids));
  }

  /** The entries among `keys` that a sheet the person may read has. */
  async findOnCharacter(characterId: string, keys: string[]): Promise<Dto[]> {
    return this.resolve(keys, (ids) => this.repo.findOnCharacter(characterId, ids));
  }

  private isOwnKind(entry: HomebrewEntry): boolean {
    return entry.system === this.kind.system && entry.type === this.kind.type;
  }

  private async resolve(
    keys: string[],
    read: (ids: string[]) => Promise<HomebrewEntry[]>,
  ): Promise<Dto[]> {
    const ids = keys.map((key) => this.kind.parseKey(key)).filter((id): id is string => !!id);
    if (ids.length === 0) return [];
    const entries = await read(ids);
    const byId = new Map(
      entries
        .filter((entry) => this.isOwnKind(entry))
        .map((entry) => [entry.id, this.kind.toDto(entry)]),
    );
    return ids.flatMap((id) => byId.get(id) ?? []);
  }
}

/** The name has its own column; `data` holds the rest of the input. */
function toStored<Input extends { name: string }>(input: Input) {
  const { name, ...data } = input;
  return { name, data };
}
