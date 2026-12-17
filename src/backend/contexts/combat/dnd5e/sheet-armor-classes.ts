import type { SupabaseClient } from '@supabase/supabase-js';

import type { ItemDto } from '@backend/contexts/items/domain/item.repo';

import { matchClassId } from '@shared/systems/dnd5e/class-match';
import type { ClassContent } from '@shared/systems/dnd5e/class-resources';
import type { Edition } from '@shared/systems/dnd5e/content/editions';
import {
  type ArmorClassSheet,
  type CarriedItem,
  sheetArmorClass,
} from '@shared/systems/dnd5e/sheet-armor-class';
import type { CharacterKind } from '@shared/types/character';

import type { Database } from '@database-types';

/** A character's row, as far as its AC goes. */
export type ArmorClassRow = Pick<
  Database['public']['Tables']['characters']['Row'],
  'id' | 'kind' | 'level' | 'attributes' | 'system_data'
>;

/** The AC in force on these sheets, by character id; null when an automatic one can't be known. */
export type ArmorClassReader = (rows: ArmorClassRow[]) => Promise<Map<string, number | null>>;

interface Sources {
  classes: { resources(edition: Edition, classId: string): ClassContent | null };
  /** The SRD files and the homebrew a sheet carries, read as whoever may read that sheet. */
  items: {
    onCharacter(characterId: string): { findByKeys(keys: string[]): Promise<ItemDto[]> };
  };
}

function toSheet(row: ArmorClassRow): ArmorClassSheet {
  const data = (row.system_data ?? {}) as Partial<ArmorClassSheet>;
  return {
    ac: data.ac ?? 10,
    acAutomatic: data.acAutomatic,
    kind: row.kind as CharacterKind,
    edition: data.edition,
    level: row.level,
    class: data.class ?? '',
    subclass: data.subclass,
    attributes: (row.attributes ?? {}) as ArmorClassSheet['attributes'],
    proficiencies: data.proficiencies,
  };
}

/**
 * The combat's AC: the sheet's own rule (`sheetArmorClass`) over what is saved right now, calculated
 * on every read, so equipping, a level or a new score never leaves an old number in the tracker.
 * Only the automatic sheets cost the extra reads.
 */
export function sheetArmorClasses(
  client: SupabaseClient<Database>,
  { classes, items }: Sources,
): ArmorClassReader {
  /** The equipped items of each character; a character whose containers can't be read isn't there. */
  async function equippedOf(ids: string[]): Promise<Map<string, CarriedItem[]>> {
    const { data, error } = await client
      .from('containers')
      .select('character_id, inventory_items(item_ref)')
      .in('character_id', ids)
      .eq('inventory_items.equipped', true);
    if (error) throw new Error(`Failed to read the equipped items: ${error.message}`);
    const refs = new Map<string, string[]>();
    for (const { character_id: id, inventory_items: entries } of data) {
      if (id) refs.set(id, [...(refs.get(id) ?? []), ...entries.map((entry) => entry.item_ref)]);
    }
    const entries = await Promise.all(
      [...refs].map(async ([id, keys]) => {
        let found: ItemDto[];
        try {
          found = await items.onCharacter(id).findByKeys(keys);
        } catch (error) {
          // Only this character's AC is unknown; the others still get theirs
          console.error(`Failed to read the items of ${id} for its AC:`, error);
          return [];
        }
        const byKey = new Map(found.map((item) => [item.key, item]));
        const carried = keys.map((ref) => ({ ref, equipped: true, item: byKey.get(ref) ?? null }));
        return [[id, carried] as const];
      }),
    );
    return new Map(entries.flat());
  }

  /** An automatic sheet's AC; null when it can't be calculated, damaged data included. */
  function automaticValue(sheet: ArmorClassSheet, equipped: CarriedItem[] | null): number | null {
    try {
      const classId = matchClassId(sheet.class);
      const content = classId ? classes.resources(sheet.edition ?? '2014', classId) : null;
      return sheetArmorClass(sheet, { items: equipped, content }).value;
    } catch (error) {
      console.error('Failed to calculate an AC for the combat:', error);
      return null;
    }
  }

  return async (rows) => {
    const sheets = rows.map((row) => [row.id, toSheet(row)] as const);
    const automatic = sheets.filter(([, sheet]) => sheet.acAutomatic === true).map(([id]) => id);
    let equipped = new Map<string, CarriedItem[]>();
    if (automatic.length > 0) {
      try {
        equipped = await equippedOf(automatic);
      } catch (error) {
        // The combat goes on: those sheets show no AC, instead of an old or a made up one
        console.error(error);
      }
    }
    return new Map(
      sheets.map(([id, sheet]) => [
        id,
        // A typed AC is read as it always was: nothing about it is calculated
        sheet.acAutomatic === true ? automaticValue(sheet, equipped.get(id) ?? null) : sheet.ac,
      ]),
    );
  };
}
