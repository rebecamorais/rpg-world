import { describe, expect, it, vi } from 'vitest';

import {
  classDataSchema,
  classTextSchema,
  classTranslationSchema,
} from '@shared/systems/dnd5e/content/class.schema';
import {
  itemDataSchema,
  itemTextSchema,
  itemTranslationSchema,
} from '@shared/systems/dnd5e/content/item.schema';
import {
  weaponMasteryDataSchema,
  weaponMasteryTextSchema,
  weaponMasteryTranslationSchema,
} from '@shared/systems/dnd5e/content/weapon-mastery.schema';

import { loadSources } from './load-source';

vi.mock('server-only', () => ({}));

const masteries = loadSources(
  'weapon-mastery',
  {
    data: weaponMasteryDataSchema,
    text: weaponMasteryTextSchema,
    translation: weaponMasteryTranslationSchema,
  },
  (value) => value,
);
const items = loadSources(
  'item',
  { data: itemDataSchema, text: itemTextSchema, translation: itemTranslationSchema },
  (value) => value,
);
const classes = loadSources(
  'class',
  { data: classDataSchema, text: classTextSchema, translation: classTranslationSchema },
  (value) => value,
);

const bySource = <T extends { source: string }>(list: T[], source: string) => {
  const found = list.find((s) => s.source === source);
  if (!found) throw new Error(`no ${source}`);
  return found;
};

// SRD 5.2.1, the class tables (Barbarian, Fighter) and the Weapon Mastery feature text (the others)
const WEAPON_MASTERY: Record<string, { level: number; value: number }[]> = {
  barbarian: [
    { level: 1, value: 2 },
    { level: 4, value: 3 },
    { level: 10, value: 4 },
  ],
  fighter: [
    { level: 1, value: 3 },
    { level: 4, value: 4 },
    { level: 10, value: 5 },
    { level: 16, value: 6 },
  ],
  paladin: [{ level: 1, value: 2 }],
  ranger: [{ level: 1, value: 2 }],
  rogue: [{ level: 1, value: 2 }],
};

// No catalog reads them yet (the sheet comes last): this keeps a bad hand edit or Weblate push out of CI
describe('maestria de armas pelo carregador', () => {
  it('só o SRD 5.2 tem as 8 propriedades, em en e pt', () => {
    expect(masteries.map((s) => [s.source, s.data.map((m) => m.id)])).toEqual([
      ['srd-5.2', ['cleave', 'graze', 'nick', 'push', 'sap', 'slow', 'topple', 'vex']],
    ]);
    expect(Object.keys(masteries[0].translations)).toEqual(['pt']);
    expect(Object.keys(masteries[0].texts)).toHaveLength(8);
  });

  it('toda arma de 2024 tem uma maestria que existe no arquivo', () => {
    const known = new Set(masteries[0].data.map((m) => m.id));
    // A generic variant ("+1 Weapon") gets its mastery from the base weapon (#280, part 3)
    const weapons = bySource(items, 'srd-5.2').data.filter(
      (i) => i.category === 'weapon' && !i.appliesTo,
    );
    // The 38 of the weapons table, plus the magic weapons with a name (staffs, Sun Blade… #280)
    expect(weapons.filter((w) => !w.rarity)).toHaveLength(38);
    expect(weapons.filter((w) => !w.mastery || !known.has(w.mastery))).toEqual([]);
  });

  it('nenhum item de 2014 tem maestria', () => {
    expect(bySource(items, 'srd-5.1').data.filter((i) => i.mastery)).toEqual([]);
  });

  it('a maestria de algumas armas, como na tabela de armas do SRD 5.2.1', () => {
    const mastery = Object.fromEntries(
      bySource(items, 'srd-5.2').data.map((i) => [i.id, i.mastery]),
    );
    expect(mastery).toMatchObject({
      greataxe: 'cleave',
      glaive: 'graze',
      dagger: 'nick',
      warhammer: 'push',
      longsword: 'sap',
      longbow: 'slow',
      quarterstaff: 'topple',
      rapier: 'vex',
    });
  });

  it('as cinco classes de 2024 dominam armas pela tabela, nível a nível', () => {
    const tables = Object.fromEntries(
      bySource(classes, 'srd-5.2')
        .data.map((c) => [c.id, c.tables?.find((t) => t.id === 'weapon-mastery')])
        .filter(([, table]) => table),
    );
    expect(Object.keys(tables).sort()).toEqual(Object.keys(WEAPON_MASTERY));
    for (const [id, values] of Object.entries(WEAPON_MASTERY)) {
      expect(tables[id]).toEqual({
        id: 'weapon-mastery',
        feature: 'weapon-mastery',
        kind: 'count',
        values,
      });
    }
  });

  it('nenhuma classe de 2014 tem maestria', () => {
    const tables = bySource(classes, 'srd-5.1').data.flatMap((c) => c.tables ?? []);
    expect(tables.filter((t) => t.id === 'weapon-mastery')).toEqual([]);
  });
});
