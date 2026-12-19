import { describe, expect, it } from 'vitest';

import { MAGIC_ARMOR_BONUS } from '@shared/systems/dnd5e/armor-bases';
import { type ArmorItem, suggestArmorClass } from '@shared/systems/dnd5e/armor-class';

import { getItemCatalog } from '../infrastructure/srd-items';
import { itemsOfEntries, madeOf } from './armor-base';

const catalog = getItemCatalog();
const BOOKS = { '2014': 'srd-5.1', '2024': 'srd-5.2' } as const;
const keyOf = (edition: '2014' | '2024', id: string) => `dnd5e:${BOOKS[edition]}:item:${id}`;

/** The item an entry of `id` made of `base` has, as the inventory reads it. */
function entryItem(edition: '2014' | '2024', id: string, base: string | null) {
  const item = catalog.find(keyOf(edition, id));
  if (!item) throw new Error(`no ${id}`);
  return madeOf(item, base ? catalog.find(keyOf(edition, base)) : null);
}

/** Worn alone (a shield, with chain mail), Dexterity 10, trained with everything. */
function acWith(edition: '2014' | '2024', id: string, base: string | null = null) {
  const item = entryItem(edition, id, base);
  const worn: ArmorItem[] = [{ ...item, ref: item.key }];
  if (item.category === 'shield') {
    const mail = catalog.find(keyOf(edition, 'chain-mail'))!;
    worn.push({ ...mail, ref: mail.key });
  }
  return suggestArmorClass({
    equipped: worn,
    attributes: { DEX: 10, CON: 10, WIS: 10, CHA: 10 },
    edition,
    shieldTraining: true,
    formulas: [],
  });
}

/**
 * Every SRD armor or shield with an AC bonus, in both books: the AC with it worn and what is left
 * out. Chain Mail is 16 and a Shield +2 in both (5.1 p. 63, 5.2.1 p. 92). The page is the item's.
 */
const TABLE: [
  edition: '2014' | '2024',
  item: string,
  /** The armor it is made of, when it is a generic one (`base_item_ref`). */
  base: string | null,
  total: number,
  attuned: number,
  page: string,
][] = [
  ['2014', '1-armor', 'chain-mail', 17, 0, '5.1 p. 208'],
  ['2014', '2-armor', 'chain-mail', 18, 0, '5.1 p. 208'],
  ['2014', '3-armor', 'chain-mail', 19, 0, '5.1 p. 208'],
  ['2024', '1-armor', 'chain-mail', 17, 0, '5.2.1 p. 210'],
  ['2024', '3-armor', 'leather-armor', 14, 0, '5.2.1 p. 210'],
  ['2014', '1-shield', null, 19, 0, '5.1 p. 242'],
  ['2014', '3-shield', null, 21, 0, '5.1 p. 242'],
  ['2024', '2-shield', null, 20, 0, '5.2.1 p. 243'],
  ['2014', 'dwarven-plate', null, 20, 0, '5.1 p. 220'],
  ['2024', 'dwarven-plate', 'half-plate-armor', 17, 0, '5.2.1 p. 219'],
  ['2014', 'elven-chain', null, 14, 0, '5.1 p. 220'],
  ['2024', 'elven-chain', 'chain-shirt', 14, 0, '5.2.1 p. 220'],
  ['2014', 'glamoured-studded-leather', null, 13, 0, '5.1 p. 224'],
  ['2024', 'glamoured-studded-leather', null, 13, 0, '5.2.1 p. 223'],
  // Attunement: the armor's AC counts, its bonus is named
  ['2014', 'demon-armor', null, 18, 1, '5.1 p. 218'],
  ['2024', 'demon-armor', 'plate-armor', 18, 1, '5.2.1 p. 218'],
  ['2014', 'red-dragon-scale-mail', null, 14, 1, '5.1 p. 219'],
  ['2024', 'gold-dragon-scale-mail', null, 14, 1, '5.2.1 p. 219'],
  ['2024', 'shield-of-the-cavalier', null, 18, 2, '5.2.1 p. 243'],
];

describe('CA das armaduras e escudos mágicos do SRD', () => {
  it.each(TABLE)(
    '%s %s feita de %s: CA %i, com sintonização fica fora +%i (%s)',
    (edition, id, base, total, attuned) => {
      const result = acWith(edition, id, base);
      expect(result).toMatchObject({ known: true, total });
      const named = result.known
        ? result.notCounted.filter((gap) => gap.code === 'magic-attunement')
        : [];
      expect(named.map((gap) => gap.value)).toEqual(attuned ? [attuned] : []);
    },
  );

  it.each(['2014', '2024'] as const)(
    'em %s, nenhum outro item mágico muda a CA além da armadura de que é feito',
    (edition) => {
      const listed = new Set(TABLE.filter(([e]) => e === edition).map(([, id]) => id));
      const others = catalog
        .list()
        .filter(({ key, magic }) => key.includes(BOOKS[edition]) && magic)
        .filter(({ category }) => category === 'armor' || category === 'shield')
        .filter(({ id }) => !listed.has(id) && !(id in MAGIC_ARMOR_BONUS));
      expect(others.length).toBeGreaterThan(10);
      for (const item of others) {
        const options = item.armorBase?.options;
        const base = !options
          ? null
          : options.includes(keyOf(edition, 'plate-armor'))
            ? 'plate-armor'
            : 'chain-mail';
        const result = acWith(edition, item.id, base);
        const expected =
          item.category === 'shield' ? 18 : base === 'plate-armor' ? 18 : base ? 16 : item.ac;
        expect([item.id, result.known && result.total]).toEqual([item.id, expected]);
      }
    },
  );

  it.each(['2014', '2024'] as const)(
    'em %s, a armadura +1 sem a escolha pede a armadura',
    (edition) => {
      expect(acWith(edition, '1-armor')).toMatchObject({ known: false, reason: 'choose-base' });
    },
  );

  it.each(['2014', '2024'] as const)(
    'em %s, o escudo +1 é o Escudo do livro (+2) mais o bônus dele',
    (edition) => {
      expect(catalog.find(keyOf(edition, '1-shield'))).toMatchObject({ ac: 2 });
    },
  );
});

describe('a armadura de que um item mágico genérico é feito', () => {
  const plus1 = keyOf('2014', '1-armor');

  it('oferece só as armaduras que o item aceita, pela chave, do mesmo livro', () => {
    const options = catalog.find(plus1)?.armorBase?.options;
    expect(options).toContain(keyOf('2014', 'chain-mail'));
    expect(options).toContain(keyOf('2014', 'leather-armor'));
    expect(options).not.toContain(keyOf('2014', 'shield'));
    expect(options).not.toContain(keyOf('2014', '1-armor'));
    expect(options).not.toContain(keyOf('2014', 'dwarven-plate'));
    expect(options).not.toContain(keyOf('2024', 'chain-mail'));
    // "Armor (medium or heavy, but not hide)"
    expect(catalog.find(keyOf('2014', 'mithral-armor'))?.armorBase?.options).not.toContain(
      keyOf('2014', 'hide-armor'),
    );
    expect(catalog.find(keyOf('2024', 'dwarven-plate'))?.armorBase?.options).toEqual([
      keyOf('2024', 'half-plate-armor'),
      keyOf('2024', 'plate-armor'),
    ]);
  });

  it('feita de cota de malha: o nome diz, a CA e o tipo são os da cota, o bônus é o do item', () => {
    const made = madeOf(
      catalog.findByKeys([plus1], 'pt')[0],
      catalog.findByKeys([keyOf('2014', 'chain-mail')], 'pt')[0],
    );
    expect(made).toMatchObject({
      key: plus1,
      id: '1-armor',
      ac: 16,
      armorType: 'heavy',
      strength: 13,
      stealthDisadvantage: true,
      acBonus: { value: 1 },
      armorBase: { chosen: keyOf('2014', 'chain-mail') },
    });
    expect(entryItem('2014', '1-armor', 'chain-mail').name).toMatch(/\(Chain Mail\)$/);
  });

  it('a de mithral não tem Força mínima nem desvantagem em Furtividade (5.1 p. 231)', () => {
    expect(entryItem('2014', 'mithral-armor', 'plate-armor')).toMatchObject({
      ac: 18,
      strength: null,
      stealthDisadvantage: false,
    });
  });

  it('uma armadura que o item não aceita é ignorada: ele volta a pedir a escolha', () => {
    for (const [id, base] of [
      ['1-armor', keyOf('2014', 'shield')],
      ['1-armor', keyOf('2014', 'dwarven-plate')],
      ['1-armor', keyOf('2024', 'chain-mail')],
      ['mithral-armor', keyOf('2014', 'hide-armor')],
    ]) {
      const item = madeOf(catalog.find(keyOf('2014', id))!, catalog.find(base));
      expect(item).toMatchObject({ key: keyOf('2014', id), ac: null });
      expect(item.armorBase?.chosen).toBeUndefined();
    }
  });

  it('sem base escolhida, só as opções; nada da base', () => {
    const plus = catalog.find(plus1)!;
    const made = madeOf(plus, null);
    expect(made.armorBase).toEqual({ options: plus.armorBase!.options });
    expect(made).toMatchObject({ ac: null, name: plus.name });
  });

  it('o peso: o do item, senão o da base num item mágico; Mithral e Barda sem número', () => {
    const mail = catalog.find(keyOf('2014', 'chain-mail'))!;
    expect(entryItem('2014', '1-armor', 'chain-mail').weight).toBe(mail.weight);
    expect(entryItem('2014', 'mithral-armor', 'chain-mail').weight).toBeNull();
    // Barding (not magic) weighs twice its armor (5.1 p. 71): left empty, never the base's
    const barding = catalog.find(keyOf('2014', 'barding'))!;
    expect(barding.armorBase?.options).toContain(mail.key);
    expect(madeOf(barding, mail)).toMatchObject({ ac: 16, weight: null });
    const own = { ...catalog.find(plus1)!, weight: 7 };
    expect(madeOf(own, mail).weight).toBe(7);
  });

  it('sem tradução se o item ou a base não têm', () => {
    const plus = catalog.find(plus1)!;
    const mail = catalog.find(keyOf('2014', 'chain-mail'))!;
    for (const [item, base, expected] of [
      [false, false, false],
      [true, false, true],
      [false, true, true],
    ] as const) {
      expect(
        madeOf({ ...plus, untranslated: item }, { ...mail, untranslated: base }).untranslated,
      ).toBe(expected);
    }
  });

  it('a base num item que não aceita base não muda nada', () => {
    const mail = catalog.find(keyOf('2014', 'chain-mail'))!;
    expect(madeOf(mail, catalog.find(keyOf('2014', 'leather-armor')))).toBe(mail);
  });

  it('duas +1 do mesmo item, de cota e de couro, na mesma lista: cada entrada com a sua (F1)', async () => {
    const entries = [
      { ref: plus1, base: keyOf('2014', 'chain-mail') },
      { ref: plus1, base: keyOf('2014', 'leather-armor') },
      { ref: plus1, base: null },
      { ref: keyOf('2014', 'gone'), base: null },
    ];
    const found = await itemsOfEntries(catalog, entries, 'en');
    expect(found.map((item) => item && [item.name, item.ac])).toEqual([
      ['+1 Armor (Chain Mail)', 16],
      ['+1 Armor (Leather Armor)', 11],
      ['+1 Armor', null],
      null,
    ]);
  });
});
