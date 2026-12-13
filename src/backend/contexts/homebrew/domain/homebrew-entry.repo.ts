/**
 * A piece of content someone made (plan 2026-10-15-conteudo-e-homebrew, step 4). The repository
 * knows nothing of a system: `data` is whatever the system's schema validated.
 */
export interface HomebrewEntry {
  id: string;
  ownerId: string;
  /** The registry's database value, `dnd_5e`. */
  system: string;
  type: 'item' | 'spell';
  name: string;
  data: unknown;
  schemaVersion: number;
  createdAt: string;
  updatedAt: string;
  /** "Deleted": still read by the sheets that use it, out of the lists. */
  archivedAt: string | null;
}

export interface NewHomebrewEntry {
  system: string;
  type: HomebrewEntry['type'];
  name: string;
  data: unknown;
}

/**
 * The system and type an edit is meant for: an entry of another kind is left alone (an item's form
 * never overwrites a spell, even with the spell's id in the address).
 */
export type EntryKind = Pick<HomebrewEntry, 'system' | 'type'>;

/** Reads and writes as the signed-in person: RLS decides what they see (only their own, for now). */
export interface HomebrewEntryRepo {
  /** The person's entries of a system and type, newest change first. */
  listOwn(
    ownerId: string,
    system: string,
    type: HomebrewEntry['type'],
    options?: { includeArchived?: boolean },
  ): Promise<HomebrewEntry[]>;
  /** The entries among `ids` the person may read (archived too); the rest are skipped. */
  findByIds(ids: string[]): Promise<HomebrewEntry[]>;
  /**
   * The entries among `ids` that a character's sheet carries, when the person may read that sheet
   * (its owner, or the GM of a table it is at); archived too. Never the rest of a library.
   */
  findOnCharacter(characterId: string, ids: string[]): Promise<HomebrewEntry[]>;
  create(ownerId: string, entry: NewHomebrewEntry): Promise<HomebrewEntry>;
  /**
   * Null when there is no such active entry of the person's, or when `expectedUpdatedAt` is given
   * and the entry changed since (the caller tells the two apart).
   */
  update(
    ownerId: string,
    kind: EntryKind,
    id: string,
    changes: { name: string; data: unknown },
    expectedUpdatedAt?: string,
  ): Promise<HomebrewEntry | null>;
  /** Sets `archived_at`; null when there is no such active entry of the person's, of this kind. */
  archive(ownerId: string, kind: EntryKind, id: string): Promise<HomebrewEntry | null>;
}
