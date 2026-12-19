import { SupabaseClient } from '@supabase/supabase-js';
import 'server-only';

import { Lore } from '@backend/contexts/lore/domain/Lore';

import { parseSystemId, toDbSystem } from '@shared/systems/registry';

import { Database, Json } from '@database-types';

import { CharacterError, CharacterErrorCodes } from '../../domain/CharacterError';
import { Character, CharacterKind } from '../../domain/entity/Character';
import { CharacterRepo } from '../../domain/repository/character.repo';
import { Attributes } from '../../domain/value-object/Attributes';
import { HealthPoints } from '../../domain/value-object/HealthPoints';
import { type DbCharacterRow, sheetMapperFor } from './sheet-mappers';

type DbCharacterInsert = Database['public']['Tables']['characters']['Insert'];

export class SupabaseCharacterRepository implements CharacterRepo {
  constructor(private readonly client: SupabaseClient<Database>) {}

  async findById(id: string): Promise<Character | null> {
    const { data, error } = await this.client
      .from('characters')
      .select('*')
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle();

    if (error) throw new Error(`Failed to find character: ${error.message}`);
    if (!data) return null;

    return this.mapToDomain(data as unknown as DbCharacterRow);
  }

  async findOwnerId(id: string): Promise<string | null> {
    const { data, error } = await this.client
      .from('characters')
      .select('owner_id')
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle();

    if (error) throw new Error(`Failed to find character owner: ${error.message}`);
    return data?.owner_id ?? null;
  }

  async findByOwner(ownerUsername: string, kind: CharacterKind = 'pc'): Promise<Character[]> {
    const { data, error } = await this.client
      .from('characters')
      .select('*')
      .eq('owner_id', ownerUsername)
      // Playable characters and the GM's enemy sheets (npc) are listed apart
      .eq('kind', kind)
      .is('deleted_at', null)
      // Newest first. Without an order the list reshuffled after every save.
      .order('created_at', { ascending: false });

    if (error) throw new Error(`Failed to list characters: ${error.message}`);

    return data.map((row) => this.mapToDomain(row as unknown as DbCharacterRow));
  }

  async save(character: Character): Promise<void> {
    const { error: charError } = await this.client.from('characters').upsert(this.toRow(character));

    if (charError) {
      throw new Error(`Failed to save character: ${charError.message}`);
    }
  }

  async saveIfUnchanged(character: Character): Promise<boolean> {
    // The trigger bumps row_version (and revision, on sheet changes) in the same statement; the
    // row_version filter makes it compare-and-set
    const { id: _id, ...row } = this.toRow(character);
    const { data, error } = await this.client
      .from('characters')
      .update(row)
      .eq('id', character.id)
      .eq('row_version', character.rowVersion)
      .is('deleted_at', null)
      .select('revision, row_version');

    if (error) throw new Error(`Failed to save character: ${error.message}`);
    const saved = data[0];
    if (!saved) return false;
    character.revision = saved.revision;
    character.rowVersion = saved.row_version;
    return true;
  }

  async announceEquipment(id: string): Promise<void> {
    // Any update of the row makes the database notify the combats the character is in
    // (trg_characters_notify_encounters); `updated_at` is not part of the sheet's revision
    const { error } = await this.client
      .from('characters')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('system_data->>acAutomatic', 'true')
      .is('deleted_at', null);
    if (error) console.error('Failed to announce the equipment change:', error.message);
  }

  async announceItemChange(ref: string): Promise<void> {
    // RLS: only the entries of containers the person may write (their own characters)
    const { data, error } = await this.client
      .from('inventory_items')
      .select('containers!inner(character_id)')
      .eq('item_ref', ref)
      .eq('equipped', true);
    const ids = [
      ...new Set(
        (data ?? []).flatMap(({ containers }) =>
          containers.character_id ? [containers.character_id] : [],
        ),
      ),
    ];
    if (error || ids.length === 0) {
      if (error) console.error('Failed to find who wears an item:', error.message);
      return;
    }
    const { error: touched } = await this.client
      .from('characters')
      .update({ updated_at: new Date().toISOString() })
      .in('id', ids)
      .eq('system_data->>acAutomatic', 'true')
      .is('deleted_at', null);
    if (touched) console.error('Failed to announce the item change:', touched.message);
  }

  private toRow(character: Character): DbCharacterInsert {
    const json = character.toJSON();
    const {
      hpCurrent,
      hpMax,
      hpTemp,
      attributes,
      system,
      id: _id,
      name: _name,
      ownerUsername: _ownerUsername,
      level: _level,
      accentColor: _accentColor,
      avatarUrl: _avatarUrl,
      sheetBackgroundUrl: _sheetBackgroundUrl,
      kind: _kind,
      revision: _revision,
      ...rest
    } = json;

    const systemId = parseSystemId(String(system));
    if (!systemId) throw new Error(`Unknown system ${system}`);

    return {
      id: character.id,
      name: character.name,
      owner_id: character.ownerUsername,
      system: toDbSystem(systemId),
      level: character.level,
      hp_current: hpCurrent as number,
      hp_max: hpMax as number,
      attributes: attributes as NonNullable<Json>,
      avatar_url: character.avatarUrl ?? null,
      sheet_background_url: character.sheetBackgroundUrl || null,
      theme_color: character.accentColor ?? '#6d28d9',
      kind: character.kind,
      system_data: { ...rest, hpTemp: hpTemp ?? 0 } as unknown as NonNullable<Json>,
      updated_at: new Date().toISOString(),
    };
  }

  async delete(id: string): Promise<boolean> {
    // RLS turns a forbidden update into a no-op rather than an error, so count affected rows.
    const { data, error } = await this.client
      .from('characters')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id)
      .is('deleted_at', null)
      .select('id');

    if (error) throw new Error(`Failed to delete character: ${error.message}`);
    return data.length > 0;
  }

  async duplicate(id: string, name: string): Promise<string> {
    const { data, error } = await this.client.rpc('duplicate_character', {
      p_character_id: id,
      p_name: name,
    });
    if (error?.message === 'character_not_found') {
      throw new CharacterError(CharacterErrorCodes.ACCESS_NOT_FOUND);
    }
    if (error) throw new Error(`Failed to duplicate character: ${error.message}`);
    return data;
  }

  private mapToDomain(row: DbCharacterRow): Character {
    const hp = new HealthPoints(row.hp_current, row.hp_max);
    const attributes = new Attributes(row.attributes as Record<string, number>);

    const lore = Lore.empty();

    const character = sheetMapperFor(row.system).fromRow(row, { attributes, hp, lore });
    character.revision = row.revision;
    character.rowVersion = row.row_version;
    return character;
  }
}
