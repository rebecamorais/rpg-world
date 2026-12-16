import { SupabaseClient } from '@supabase/supabase-js';

import { Database, Json } from '@database-types';

import { HomebrewError, HomebrewErrorCodes } from '../domain/HomebrewError';
import type {
  EntryKind,
  HomebrewEntry,
  HomebrewEntryRepo,
  NewHomebrewEntry,
} from '../domain/homebrew-entry.repo';

type Row = Omit<Database['public']['Tables']['homebrew_entries']['Row'], 'visibility'>;

const COLUMNS =
  'id, owner_id, system, type, name, data, schema_version, created_at, updated_at, archived_at';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const toEntry = (row: Row): HomebrewEntry => ({
  id: row.id,
  ownerId: row.owner_id,
  system: row.system,
  type: row.type as HomebrewEntry['type'],
  name: row.name,
  data: row.data,
  schemaVersion: row.schema_version,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  archivedAt: row.archived_at,
});

/** `character_homebrew_entries` answers nothing at all for more ids than this in one call. */
const RPC_IDS = 500;
/** Ids in a `.in()` filter travel in the URL: 100 uuids are about 4 KB, safe for any proxy. */
const URL_IDS = 100;

/**
 * Reads the entries of any number of ids, in parts: a sheet or a library may have more than one call
 * takes. Malformed ids are left out (they can't exist, and one makes Postgres fail the whole query).
 */
async function readInParts(
  ids: string[],
  size: number,
  read: (part: string[]) => PromiseLike<{
    data: unknown;
    error: { code?: string; message: string } | null;
  }>,
): Promise<HomebrewEntry[]> {
  const wanted = [...new Set(ids)].filter((id) => UUID.test(id));
  const parts = Array.from({ length: Math.ceil(wanted.length / size) }, (_, i) =>
    wanted.slice(i * size, (i + 1) * size),
  );
  const results = await Promise.all(parts.map(read));
  return results.flatMap(({ data, error }) => {
    if (error) throw failed('read', error);
    return ((data ?? []) as Row[]).map(toEntry);
  });
}

/** The rules the database enforces, as the app's own errors; anything else is unexpected. */
function knownError(error: { code?: string; message: string }): HomebrewError | null {
  // uq_homebrew_entries_active_name
  if (error.code === '23505') return new HomebrewError(HomebrewErrorCodes.DUPLICATE_NAME);
  if (error.code === 'P0001' && error.message === 'homebrew_limit_reached') {
    return new HomebrewError(HomebrewErrorCodes.LIMIT_REACHED);
  }
  return null;
}

const failed = (what: string, error: { code?: string; message: string }) =>
  knownError(error) ?? new Error(`Failed to ${what} a homebrew entry: ${error.message}`);

export class SupabaseHomebrewEntryRepository implements HomebrewEntryRepo {
  constructor(private readonly client: SupabaseClient<Database>) {}

  async listOwn(
    ownerId: string,
    system: string,
    type: HomebrewEntry['type'],
    { includeArchived = false }: { includeArchived?: boolean } = {},
  ): Promise<HomebrewEntry[]> {
    let query = this.client
      .from('homebrew_entries')
      .select(COLUMNS)
      .eq('owner_id', ownerId)
      .eq('system', system)
      .eq('type', type);
    if (!includeArchived) query = query.is('archived_at', null);
    const { data, error } = await query.order('updated_at', { ascending: false });
    if (error) throw failed('list', error);
    return (data ?? []).map(toEntry);
  }

  async findByIds(ids: string[]): Promise<HomebrewEntry[]> {
    return readInParts(ids, URL_IDS, (part) =>
      this.client.from('homebrew_entries').select(COLUMNS).in('id', part),
    );
  }

  async findOnCharacter(characterId: string, ids: string[]): Promise<HomebrewEntry[]> {
    if (!UUID.test(characterId)) return [];
    return readInParts(ids, RPC_IDS, (part) =>
      this.client.rpc('character_homebrew_entries', {
        p_character_id: characterId,
        p_ids: part,
      }),
    );
  }

  async create(ownerId: string, entry: NewHomebrewEntry): Promise<HomebrewEntry> {
    const { data, error } = await this.client
      .from('homebrew_entries')
      .insert({
        owner_id: ownerId,
        system: entry.system,
        type: entry.type,
        name: entry.name,
        data: entry.data as NonNullable<Json>,
      })
      .select(COLUMNS)
      .single();
    if (error) throw failed('create', error);
    return toEntry(data);
  }

  async update(
    ownerId: string,
    kind: EntryKind,
    id: string,
    changes: { name: string; data: unknown },
    expectedUpdatedAt?: string,
  ): Promise<HomebrewEntry | null> {
    let query = this.client
      .from('homebrew_entries')
      .update({ name: changes.name, data: changes.data as NonNullable<Json> })
      .eq('id', id)
      .eq('owner_id', ownerId)
      .eq('system', kind.system)
      .eq('type', kind.type)
      .is('archived_at', null);
    if (expectedUpdatedAt) query = query.eq('updated_at', expectedUpdatedAt);
    const { data, error } = await query.select(COLUMNS).maybeSingle();
    if (error) throw failed('update', error);
    return data ? toEntry(data) : null;
  }

  async archive(ownerId: string, kind: EntryKind, id: string): Promise<HomebrewEntry | null> {
    const { data, error } = await this.client
      .from('homebrew_entries')
      .update({ archived_at: new Date().toISOString() })
      .eq('id', id)
      .eq('owner_id', ownerId)
      .eq('system', kind.system)
      .eq('type', kind.type)
      .is('archived_at', null)
      .select(COLUMNS)
      .maybeSingle();
    if (error) throw failed('archive', error);
    return data ? toEntry(data) : null;
  }
}
