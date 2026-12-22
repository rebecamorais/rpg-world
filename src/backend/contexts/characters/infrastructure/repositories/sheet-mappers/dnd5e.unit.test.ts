import { describe, expect, it } from 'vitest';

import { Lore } from '@backend/contexts/lore/domain/Lore';

import { readHitDice } from '@shared/systems/dnd5e/hit-dice';

import { Attributes } from '../../../domain/value-object/Attributes';
import { HealthPoints } from '../../../domain/value-object/HealthPoints';
import { dnd5eSheetMapper } from './dnd5e';
import { sheetMapperFor } from './index';
import type { CommonCharacterFields, DbCharacterRow } from './types';

function row(overrides: Partial<DbCharacterRow> = {}): DbCharacterRow {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    name: 'Legacy',
    owner_id: 'owner',
    system: 'dnd_5e',
    level: 1,
    hp_current: 8,
    hp_max: 8,
    attributes: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    avatar_url: null,
    sheet_background_url: null,
    theme_color: '#6d28d9',
    kind: 'pc',
    system_data: {},
    revision: 3,
    row_version: 4,
    ...overrides,
  } as unknown as DbCharacterRow;
}

function common(): CommonCharacterFields {
  return {
    attributes: new Attributes({ str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }),
    hp: new HealthPoints(8, 8),
    lore: Lore.empty(),
  };
}

describe('dnd5eSheetMapper', () => {
  it('reads actions, hidden actions and settings as stored, and writes them back (#365)', () => {
    const stored = {
      actions: [
        {
          id: '0b8f6a52-3c1d-4e7a-8d2b-5a9c7e1f4b30',
          name: 'Unarmed',
          attack: { v: 1, formula: '1d20 + PROF + STR' },
        },
      ],
      hiddenActions: ['gen:dnd5e:srd-5.1:item:dagger:thrown'],
      settings: { halfProficiency: { 'jack-of-all-trades': false }, future: { kept: true } },
    };
    const json = dnd5eSheetMapper.fromRow(row({ system_data: stored }), common()).toJSON();
    expect(json).toMatchObject(stored);
  });

  it('a sheet without them stays without them', () => {
    const json = dnd5eSheetMapper.fromRow(row({ system_data: {} }), common()).toJSON();
    expect(json.actions).toBeUndefined();
    expect(json.hiddenActions).toBeUndefined();
    expect(json.settings).toBeUndefined();
  });

  it('keeps the old 30 ft speed for a sheet saved without one', () => {
    expect(dnd5eSheetMapper.fromRow(row({ system_data: {} }), common()).toJSON().speed).toBe(30);
  });

  it('reads legacy hit dice {total,current} as what was spent', () => {
    const sheet = dnd5eSheetMapper.fromRow(
      row({ level: 5, system_data: { hitDice: { total: '5d10', current: 2 } } }),
      common(),
    );
    expect(sheet.toJSON().hitDice).toEqual(readHitDice({ total: '5d10', current: 2 }, 5));
  });

  it('keeps the other legacy defaults', () => {
    const json = dnd5eSheetMapper.fromRow(row(), common()).toJSON();
    expect(json as Record<string, unknown>).toMatchObject({
      ac: 10,
      initiative: 0,
      passivePerception: 10,
      hpTemp: 0,
    });
    expect(json.system).toBe('dnd5e');
  });

  // The PUT schema accepts 0 for all three; a Shrieker sheet has speed 0
  it.each(['speed', 'ac', 'passivePerception'])('%s saved as 0 reads back as 0', (key) => {
    const json = dnd5eSheetMapper.fromRow(row({ system_data: { [key]: 0 } }), common()).toJSON();
    expect((json as Record<string, unknown>)[key]).toBe(0);
  });

  it('a null value still reads as the default', () => {
    const system_data = { speed: null, ac: null, passivePerception: null };
    const json = dnd5eSheetMapper.fromRow(row({ system_data }), common()).toJSON();
    expect(json as Record<string, unknown>).toMatchObject({
      speed: 30,
      ac: 10,
      passivePerception: 10,
    });
  });
});

describe('sheetMapperFor', () => {
  it('resolves the stored dnd_5e value', () => {
    expect(sheetMapperFor('dnd_5e')).toBe(dnd5eSheetMapper);
  });

  it('fails the same way as before for a system with no mapper', () => {
    expect(() => sheetMapperFor('pathfinder_2e')).toThrow(
      'System pathfinder_2e not implemented in repository mapping',
    );
  });
});

describe('CA automática na linha do banco', () => {
  const read = (system_data: Record<string, unknown>) =>
    dnd5eSheetMapper.fromRow(row({ system_data } as Partial<DbCharacterRow>), common()).toJSON();

  it.each([undefined, false, 'true', 1, null])('só `true` liga: %s é manual', (acAutomatic) => {
    const sheet = read({ ac: 15, acAutomatic });
    expect(sheet).toMatchObject({ ac: 15 });
    // Undefined: the key doesn't get into the row of a sheet that never had it
    expect(sheet.acAutomatic).toBeUndefined();
  });

  it.each([
    [0, 0],
    [undefined, 10],
    [17, 17],
  ])('CA digitada salva %s abre como %s, o mesmo que o combate mostra', (ac, shown) => {
    expect(read({ ac }).ac).toBe(shown);
  });

  it('`true` volta como estava, com o número digitado ao lado', () => {
    expect(read({ ac: 15, acAutomatic: true })).toMatchObject({ ac: 15, acAutomatic: true });
  });
});

describe('Inspiração na linha do banco', () => {
  const read = (system_data: Record<string, unknown>) =>
    dnd5eSheetMapper.fromRow(row({ system_data } as Partial<DbCharacterRow>), common()).toJSON();

  it.each([undefined, false, 'true', 1, null])('Inspiração: %s é não ter', (inspiration) => {
    expect(read({ inspiration }).inspiration).toBeUndefined();
  });

  it('Inspiração: `true` volta como estava', () => {
    expect(read({ inspiration: true }).inspiration).toBe(true);
  });
});
