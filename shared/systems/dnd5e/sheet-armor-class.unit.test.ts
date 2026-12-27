import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { getClassCatalog } from '@backend/contexts/classes/infrastructure/srd-classes';

import type { ArmorId } from './armor-bases';
import { CLASS_IDS, matchClassId } from './class-match';
import { EDITIONS } from './content/editions';
import {
  type ArmorClassSheet,
  type CarriedItem,
  type SheetArmorClass,
  sheetArmorClass,
  sheetClassId,
  storedArmorClass,
} from './sheet-armor-class';

const ATTRIBUTES = { STR: 10, DEX: 16, CON: 14, INT: 10, WIS: 18, CHA: 12 };

const worn = (id: string, armorType: ArmorId, ac: number, equipped = true): CarriedItem => ({
  ref: `ref:${id}`,
  equipped,
  item: { id, category: armorType === 'shield' ? 'shield' : 'armor', ac, armorType },
});
const LEATHER = worn('leather-armor', 'light', 11);
const CHAIN_MAIL = worn('chain-mail', 'heavy', 16);
const SHIELD = worn('shield', 'shield', 2);
const GONE: CarriedItem = { ref: 'ref:gone', equipped: true, item: null };

/** An automatic sheet with what its class gives, read from the real books. */
function read(
  fields: Partial<ArmorClassSheet>,
  items: CarriedItem[] | null = [],
  classUnknown = false,
): SheetArmorClass {
  const sheet: ArmorClassSheet = {
    ac: 12,
    acAutomatic: true,
    level: 1,
    class: '',
    attributes: ATTRIBUTES,
    ...fields,
  };
  const classId = matchClassId(sheet.class);
  const content =
    classId && !classUnknown ? getClassCatalog().resources(sheet.edition ?? '2014', classId) : null;
  return sheetArmorClass(sheet, { items, content, classUnknown });
}
const value = (...args: Parameters<typeof read>) => read(...args).value;
const gaps = (...args: Parameters<typeof read>) => {
  const { calculated } = read(...args);
  return calculated.known ? calculated.notCounted : null;
};

describe('manual e automática', () => {
  it.each([undefined, false, 'true', 1, null])(
    'sem a marca (%s), vale o número digitado, e a conta vem junto só para informar',
    (acAutomatic) => {
      const sheet = { acAutomatic: acAutomatic as boolean };
      const result = read(sheet, [CHAIN_MAIL]);
      expect(result).toMatchObject({ automatic: false, value: 12, calculated: { total: 16 } });
      // With no calculation at all the typed number stays
      expect(value(sheet, null)).toBe(12);
      expect(value(sheet, [LEATHER, CHAIN_MAIL])).toBe(12);
    },
  );

  it('com a marca vale a conta, nunca o número digitado', () => {
    expect(read({}, [CHAIN_MAIL, SHIELD])).toMatchObject({ automatic: true, value: 18 });
  });

  it('o que está na mochila sem equipar não conta, nem o que saiu do catálogo', () => {
    const unequipped = [
      { ...CHAIN_MAIL, equipped: false },
      { ...GONE, equipped: false },
    ];
    expect(value({}, unequipped)).toBe(13);
  });

  it('atributo que falta na ficha vale 10', () => {
    expect(value({ attributes: {} })).toBe(10);
  });
});

describe('sem como calcular: diz o motivo e não mostra número', () => {
  it.each([
    ['itens que não se sabe quais são', null, 'items-unknown', []],
    ['item que saiu do catálogo', [SHIELD, GONE], 'missing-item', ['ref:gone']],
    [
      'duas armaduras',
      [LEATHER, CHAIN_MAIL],
      'several-armors',
      ['ref:leather-armor', 'ref:chain-mail'],
    ],
    ['dois escudos', [SHIELD, { ...SHIELD, ref: 'b' }], 'several-shields', ['ref:shield', 'b']],
  ] as const)('%s', (_, items, reason, refs) => {
    expect(read({}, items && [...items])).toEqual({
      automatic: true,
      value: null,
      calculated: { known: false, reason, refs },
      untrained: [],
    });
  });

  it('item homebrew estragado equipado (salvo como equipamento, sem CA): nunca 10 + DES', () => {
    const damaged: CarriedItem = {
      ref: 'dnd5e:homebrew:item:x',
      equipped: true,
      item: { id: 'x', category: 'gear', ac: null, homebrew: { invalid: true } },
    };
    expect(read({}, [damaged, SHIELD])).toEqual({
      automatic: true,
      value: null,
      calculated: { known: false, reason: 'unreadable-item', refs: ['dnd5e:homebrew:item:x'] },
      untrained: [],
    });
    // In the backpack only, it changes nothing
    expect(value({}, [{ ...damaged, equipped: false }, SHIELD])).toBe(15);
  });

  it('arma homebrew estragada equipada não muda a CA: só o que pode ser armadura a deixa desconhecida', () => {
    const blade: CarriedItem = {
      ref: 'dnd5e:homebrew:item:blade',
      equipped: true,
      item: { id: 'blade', category: 'weapon', ac: null, homebrew: { invalid: true } },
    };
    expect(read({}, [blade, SHIELD])).toMatchObject({ value: 15 });
    // The same damage on anything that could be armor still says so
    const gear = { ...blade, item: { ...blade.item!, category: 'gear' } };
    expect(read({}, [gear, SHIELD]).calculated).toMatchObject({ reason: 'unreadable-item' });
  });

  it('armadura ou escudo homebrew estragado equipado dá o motivo próprio, com o item', () => {
    const damaged = (category: string, armorType: ArmorId): CarriedItem => ({
      ref: `dnd5e:homebrew:item:${category}`,
      equipped: true,
      item: { id: category, category, ac: null, armorType, homebrew: { invalid: true } },
    });
    for (const [category, type] of [
      ['armor', 'heavy'],
      ['shield', 'shield'],
    ] as const) {
      const item = damaged(category, type);
      expect(read({}, [item]).calculated).toEqual({
        known: false,
        reason: 'damaged-item',
        refs: [item.ref],
      });
      expect(read({}, [item]).value).toBeNull();
    }
  });

  it.each([NaN, 'forte', null])('atributo que não é número (%s)', (DEX) => {
    const attributes = { ...ATTRIBUTES, DEX: DEX as number };
    expect(read({ attributes })).toMatchObject(
      // A null score is a missing one
      DEX === null ? { value: 10 } : { value: null, calculated: { reason: 'unreadable-ability' } },
    );
  });

  it('a classe que não carregou só impede a conta quando ela mudaria o número', () => {
    const failed = (fields: Partial<ArmorClassSheet>, items: CarriedItem[] = []) =>
      read(fields, items, true);
    const unknown = { value: null, calculated: { reason: 'class-unknown' } };

    for (const id of ['monk', 'barbarian', 'sorcerer'])
      expect(failed({ class: id, edition: '2014' })).toMatchObject(unknown);
    // Only when the caller says so: no content alone is a class the books don't have
    const noContent = {
      ac: 12,
      acAutomatic: true,
      edition: '2014',
      level: 1,
      class: 'monk',
    } as const;
    expect(
      sheetArmorClass({ ...noContent, attributes: ATTRIBUTES }, { items: [], content: null }).value,
    ).toBe(13);
    expect(failed({ class: 'monk', edition: '2014' }, [LEATHER]).value).toBe(14);
    expect(failed({ class: 'wizard', edition: '2014' }, [SHIELD]).value).toBe(15);
    // Without an edition the class is not followed anyway
    expect(failed({ class: 'monk' }).value).toBe(13);
    // 2024: whether the shield counts depends on the training
    expect(failed({ class: 'wizard', edition: '2024' }, [LEATHER, SHIELD])).toMatchObject(unknown);
    expect(failed({ class: 'wizard', edition: '2024' }, [LEATHER]).value).toBe(14);
    expect(failed({ class: 'wizard', edition: '2024', kind: 'npc' }, [SHIELD]).value).toBe(15);
    // Two classes: no formula is applied, so there is nothing to wait for
    expect(failed({ class: 'Monge/Mago', edition: '2014' }).value).toBe(13);
    // And nothing is said about a training nobody could read
    expect(failed({ class: 'wizard', edition: '2014' }, [CHAIN_MAIL]).untrained).toEqual([]);
  });
});

describe('fórmulas da classe, pelo livro da edição', () => {
  it.each([
    ['2014', 'barbarian', undefined, 1, 15, 17],
    ['2024', 'Bárbaro', undefined, 1, 15, 17],
    ['2014', 'Monge 3', undefined, 3, 17, 15],
    ['2024', 'monk', undefined, 1, 17, 15],
    ['2014', 'sorcerer', 'Draconic Bloodline', 1, 16, 18],
    ['2014', 'Feiticeira', 'linhagem dracônica', 1, 16, 18],
    ['2024', 'sorcerer', 'Draconic Sorcery', 3, 14, 16],
  ] as const)('%s %s (%s) nível %i', (edition, name, subclass, level, bare, withShield) => {
    // Trained by hand, so 2024 counts every shield
    const proficiencies = { armor: { added: ['shield'] } };
    const sheet = { edition, class: name, subclass, level, proficiencies };
    expect(value(sheet)).toBe(bare);
    expect(value(sheet, [SHIELD])).toBe(withShield);
    // Any armor takes its place
    expect(value(sheet, [LEATHER])).toBe(14);
  });

  it('a dracônica de 2024 pelo nome em português', () => {
    const sheet = { edition: '2024', class: 'Feiticeira', level: 3 } as const;
    expect(value({ ...sheet, subclass: 'Feitiçaria Dracônica' })).toBe(14);
  });

  it('subclasse escrita que os livros não têm: a fórmula que pode faltar é dita', () => {
    const at = (edition: '2014' | '2024', subclass: string | undefined, level = 3) =>
      gaps({ edition, class: 'sorcerer', subclass, level });
    expect(at('2024', 'Linhagem Dracônica')).toEqual([
      { code: 'subclass-unknown', formula: 'draconic-2024', subclass: 'Linhagem Dracônica' },
    ]);
    expect(at('2014', 'Wild Magic', 1)).toEqual([
      { code: 'subclass-unknown', formula: 'draconic-2014', subclass: 'Wild Magic' },
    ]);
    // Before the feature's level, nothing to leave out; with no subclass written, nothing to say
    expect(at('2024', 'Linhagem Dracônica', 2)).toEqual([]);
    expect(at('2024', undefined)).toEqual([]);
    expect(at('2024', '  ')).toEqual([]);
    // Armor on: no formula would count anyway
    expect(
      gaps({ edition: '2024', class: 'sorcerer', subclass: 'x', level: 3 }, [LEATHER]),
    ).toEqual([]);
  });

  it('a dracônica de 2024 só vem no nível 3, e só com a subclasse dela', () => {
    const sheet = { edition: '2024', class: 'sorcerer', attributes: { DEX: 10, CHA: 18 } } as const;
    expect(value({ ...sheet, subclass: 'draconic', level: 2 })).toBe(10);
    expect(value({ ...sheet, subclass: 'draconic', level: 3 })).toBe(14);
    expect(value({ ...sheet, subclass: 'Wild Magic', level: 20 })).toBe(10);
    expect(value({ ...sheet, level: 20 })).toBe(10);
  });

  it('o monge com escudo: a ficha diz qual fórmula perdeu', () => {
    expect(gaps({ edition: '2014', class: 'monk' }, [SHIELD])).toEqual([
      { code: 'formula-without-shield', formula: 'monk' },
    ]);
  });

  it('nenhuma outra classe do SRD tem fórmula', () => {
    for (const edition of EDITIONS) {
      for (const id of CLASS_IDS.filter((id) => !['barbarian', 'monk'].includes(id)))
        expect(read({ edition, class: id, level: 20 })).toMatchObject({
          value: 13,
          calculated: { notCounted: [] },
        });
    }
  });

  it('sem edição a ficha não segue a classe, e a conta diz qual fórmula ficou de fora', () => {
    expect(value({ class: 'monk' })).toBe(13);
    expect(gaps({ class: 'monk' })).toEqual([{ code: 'formula-without-edition', formula: 'monk' }]);
    expect(gaps({ class: 'barbarian' }, [SHIELD])).toEqual([
      { code: 'formula-without-edition', formula: 'barbarian' },
    ]);
    expect(gaps({ class: 'monk' }, [LEATHER])).toEqual([]);
    expect(gaps({ class: 'wizard' })).toEqual([]);
  });

  it('com mais de uma classe no texto não escolhe nenhuma, e diz', () => {
    const several = { edition: '2014', class: 'Monge/Bárbaro' } as const;
    expect(value(several)).toBe(13);
    expect(gaps(several)).toEqual([{ code: 'several-classes' }]);
    expect(gaps(several, [LEATHER])).toEqual([{ code: 'training-unchecked' }]);
    expect(gaps({ edition: '2014', class: 'Monge/Mago' })).toEqual([{ code: 'several-classes' }]);
    expect(gaps({ edition: '2014', class: 'Mago/Ladino' })).toEqual([]);
    // Neither does a sheet with no edition: one reason is enough
    expect(gaps({ class: 'Monge/Bárbaro' })).toEqual([{ code: 'several-classes' }]);
  });
});

describe('treino com armadura', () => {
  it('2014: avisa e a CA não muda', () => {
    expect(read({ edition: '2014', class: 'wizard' }, [CHAIN_MAIL, SHIELD])).toMatchObject({
      value: 18,
      untrained: [
        { ref: 'ref:chain-mail', type: 'heavy' },
        { ref: 'ref:shield', type: 'shield' },
      ],
    });
  });

  it('2024: a armadura avisa e conta; o escudo não soma', () => {
    const result = read({ edition: '2024', class: 'wizard' }, [CHAIN_MAIL, SHIELD]);
    expect(result).toMatchObject({
      value: 16,
      calculated: { notCounted: [{ code: 'shield-untrained', ref: 'ref:shield' }] },
    });
    expect(result.untrained).toHaveLength(2);
  });

  it('com o treino da classe, da subclasse ou marcado na ficha não avisa', () => {
    expect(read({ edition: '2024', class: 'fighter' }, [CHAIN_MAIL, SHIELD])).toMatchObject({
      value: 18,
      untrained: [],
    });
    const life = { edition: '2014', class: 'cleric', subclass: 'Life Domain' } as const;
    expect(read(life, [CHAIN_MAIL]).untrained).toEqual([]);
    expect(read({ ...life, subclass: 'War' }, [CHAIN_MAIL]).untrained).toHaveLength(1);
    const added = { armor: { added: ['shield'] } };
    expect(value({ edition: '2024', class: 'wizard', proficiencies: added }, [SHIELD])).toBe(15);
    const off = { armor: { off: ['shield'] } };
    expect(value({ edition: '2024', class: 'fighter', proficiencies: off }, [SHIELD])).toBe(13);
  });

  it.each([
    ['Mago/Guerreiro', 'Guerreiro/Mago'],
    ['Wizard Fighter', 'Fighter Wizard'],
  ])('com duas classes (%s, %s) o treino não é conferido: a ordem não muda nada', (a, b) => {
    for (const name of [a, b]) {
      const result = read({ edition: '2024', class: name }, [CHAIN_MAIL, SHIELD]);
      expect(result).toMatchObject({
        value: 18,
        untrained: [],
        calculated: { notCounted: [{ code: 'training-unchecked' }] },
      });
    }
    // A shield alone counts as worn; a weapon or nothing says nothing about training
    expect(gaps({ edition: '2024', class: a }, [SHIELD])).toEqual([{ code: 'training-unchecked' }]);
    const sword: CarriedItem = {
      ref: 'sword',
      equipped: true,
      item: { id: 'longsword', category: 'weapon', ac: null },
    };
    expect(gaps({ edition: '2024', class: a }, [sword])).toEqual([]);
    expect(gaps({ edition: '2024', class: a }, [])).toEqual([]);
  });

  it('sem edição não avisa nem tira o escudo', () => {
    expect(read({ class: 'wizard' }, [CHAIN_MAIL, SHIELD])).toMatchObject({
      value: 18,
      untrained: [],
    });
  });

  it('ficha de NPC é treinada com o que veste', () => {
    const npc = { edition: '2024', class: 'wizard', kind: 'npc' } as const;
    expect(read(npc, [CHAIN_MAIL, SHIELD])).toMatchObject({ value: 18, untrained: [] });
  });

  it.each(EDITIONS)('a cota élfica conta como treinada (%s)', (edition) => {
    const elven = worn('elven-chain', 'medium', 13);
    expect(read({ edition, class: 'wizard' }, [elven])).toMatchObject({ value: 15, untrained: [] });
  });
});

describe('dados estragados', () => {
  it.each([{ armor: { added: 5 } }, { armor: { off: 5 } }])(
    'proficiências %j: sem número, com o motivo, sem quebrar',
    (proficiencies) => {
      const sheet = { edition: '2024', class: 'fighter', proficiencies } as never;
      expect(read(sheet, [CHAIN_MAIL])).toEqual({
        automatic: true,
        value: null,
        calculated: { known: false, reason: 'unreadable-sheet', refs: [] },
        untrained: [],
      });
      // A typed AC doesn't depend on any of it
      expect(read({ ...(sheet as object), acAutomatic: undefined }, [CHAIN_MAIL]).value).toBe(12);
    },
  );
});

describe('o que a ficha salvou', () => {
  it.each([
    [17, 17],
    [0, 0],
    [undefined, 10],
    [null, 10],
  ])('CA digitada salva %s se lê %s, na ficha e no combate', (saved, ac) => {
    expect(storedArmorClass(saved)).toBe(ac);
  });

  it.each([
    ['Bárbaro', 'barbarian'],
    ['', null],
    [5, null],
    [null, null],
    [{ name: 'fighter' }, null],
  ])('classe salva %j: %s, sem quebrar', (saved, classId) => {
    expect(sheetClassId(saved)).toBe(classId);
  });
});

describe('propriedades', () => {
  const score = fc.integer({ min: 1, max: 30 });
  const sheet = fc.record({
    ac: fc.integer({ min: 0, max: 1000 }),
    edition: fc.constantFrom(undefined, ...EDITIONS),
    level: fc.integer({ min: 1, max: 20 }),
    class: fc.constantFrom('', 'Artífice', 'Monge/Mago', ...CLASS_IDS),
    subclass: fc.constantFrom(undefined, 'draconic', 'berserker'),
    attributes: fc.record({ DEX: score, CON: score, WIS: score, CHA: score }),
  });
  const items = fc.option(fc.subarray([LEATHER, CHAIN_MAIL, SHIELD, GONE]), { nil: null });

  it('o número digitado sempre vence, com qualquer ficha e equipamento', async () => {
    await fc.assert(
      fc.property(sheet, items, (fields, carried) => {
        const manual = read({ ...fields, acAutomatic: undefined }, carried);
        expect(manual.automatic).toBe(false);
        expect(manual.value).toBe(fields.ac);
      }),
    );
  });

  it('automática: o total é a soma das partes, ou não há número', async () => {
    await fc.assert(
      fc.property(sheet, items, (fields, carried) => {
        const { value: shown, calculated } = read(fields, carried);
        if (!calculated.known) return shown === null;
        return shown === calculated.parts.reduce((all, part) => all + part.value, 0);
      }),
    );
  });

  it('automática: o número digitado guardado nunca entra na conta', async () => {
    await fc.assert(
      fc.property(sheet, items, fc.nat(1000), (fields, carried, ac) => {
        expect(read({ ...fields, ac }, carried)).toEqual(read(fields, carried));
      }),
    );
  });
});
