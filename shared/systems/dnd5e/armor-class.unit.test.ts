import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import type { ArmorId } from './armor-bases';
import { type ArmorClassRequest, type ArmorItem, suggestArmorClass } from './armor-class';

const armor = (id: string, armorType: ArmorId, ac: number): ArmorItem => ({
  ref: `dnd5e:srd-5.1:item:${id}`,
  id,
  category: 'armor',
  ac,
  armorType,
});

const LEATHER = armor('leather-armor', 'light', 11);
const BREASTPLATE = armor('breastplate', 'medium', 14);
const PLATE = armor('plate-armor', 'heavy', 18);
const SHIELD: ArmorItem = { ...armor('shield', 'shield', 2), category: 'shield' };

type Scores = ArmorClassRequest['attributes'];
type Fields = Partial<Omit<ArmorClassRequest, 'attributes'> & Scores>;

/** Dexterity 16 (+3) and 10 on the others, unless the test says so. */
const suggest = (equipped: ArmorItem[], fields: Fields = {}) => {
  const { DEX = 16, CON = 10, WIS = 10, CHA = 10, ...rules } = fields;
  return suggestArmorClass({
    equipped,
    attributes: { DEX, CON, WIS, CHA },
    edition: '2014',
    shieldTraining: true,
    formulas: [],
    ...rules,
  });
};
const total = (...args: Parameters<typeof suggest>) => {
  const result = suggest(...args);
  return result.known ? result.total : null;
};

describe.each(['2014', '2024'] as const)('CA pelos itens equipados (%s)', (edition) => {
  it.each([
    // Dexterity 16 (+3), 14 (+2), 10 (0) and 6 (-2)
    ['sem armadura', [], [13, 12, 10, 8]],
    ['couro (leve): a Destreza toda', [LEATHER], [14, 13, 11, 9]],
    ['peitoral (média): no máximo +2', [BREASTPLATE], [16, 16, 14, 12]],
    ['placas (pesada): sem Destreza', [PLATE], [18, 18, 18, 18]],
    ['só o escudo', [SHIELD], [15, 14, 12, 10]],
    ['couro e escudo', [LEATHER, SHIELD], [16, 15, 13, 11]],
    ['placas e escudo', [SHIELD, PLATE], [20, 20, 20, 20]],
  ])('%s', (_, equipped, totals) => {
    expect([16, 14, 10, 6].map((DEX) => total(equipped, { edition, DEX }))).toEqual(totals);
  });
});

describe('partes da soma', () => {
  it('sem armadura: 10 e a Destreza', () => {
    expect(suggest([])).toEqual({
      known: true,
      total: 13,
      parts: [
        { source: 'unarmored', value: 10 },
        { source: 'dexterity', value: 3 },
      ],
      notCounted: [],
    });
  });

  it('a média diz quando o limite cortou a Destreza', () => {
    expect(suggest([BREASTPLATE, SHIELD])).toMatchObject({
      parts: [
        { source: 'armor', ref: BREASTPLATE.ref, value: 14 },
        { source: 'dexterity', value: 2, max: 2 },
        { source: 'shield', ref: SHIELD.ref, value: 2 },
      ],
    });
    expect(suggest([BREASTPLATE], { DEX: 14 })).toMatchObject({
      parts: [{ source: 'armor' }, { source: 'dexterity', value: 2 }],
    });
    const atLimit = suggest([BREASTPLATE], { DEX: 14 });
    expect(atLimit.known && atLimit.parts[1]).not.toHaveProperty('max');
  });

  it('a pesada não tem a parte da Destreza', () => {
    expect(suggest([PLATE])).toMatchObject({
      parts: [{ source: 'armor', ref: PLATE.ref, value: 18 }],
    });
  });

  it('uma arma equipada não conta', () => {
    const sword = { ref: 'sword', id: 'longsword', category: 'weapon', ac: null };
    expect(suggest([sword, LEATHER])).toEqual(suggest([LEATHER]));
  });
});

describe('o que não dá para decidir', () => {
  it('duas armaduras ou dois escudos', () => {
    expect(suggest([LEATHER, PLATE])).toEqual({
      known: false,
      reason: 'several-armors',
      refs: [LEATHER.ref, PLATE.ref],
    });
    const other = { ...SHIELD, ref: 'other' };
    expect(suggest([SHIELD, LEATHER, other])).toEqual({
      known: false,
      reason: 'several-shields',
      refs: [SHIELD.ref, 'other'],
    });
  });

  it.each([
    ['sem CA', { ...PLATE, ac: null }],
    ['sem tipo', { ...PLATE, armorType: undefined }],
    ['com tipo de escudo', { ...PLATE, armorType: 'shield' as const }],
  ])('armadura %s', (_, item) => {
    expect(suggest([item, SHIELD])).toEqual({
      known: false,
      reason: 'unknown-armor',
      refs: [PLATE.ref],
    });
  });
});

describe('o que fica fora da soma, com nome', () => {
  it('o bônus mágico da armadura e do escudo', () => {
    const elven = armor('elven-chain', 'medium', 13);
    const shield = { ...SHIELD, ref: 'plus-1', id: '1-shield', ac: null };
    expect(suggest([elven, shield], { DEX: 10 })).toMatchObject({
      // The +1 shield has no number in the books: the sum takes the common shield's
      total: 15,
      notCounted: [
        { code: 'magic-bonus', ref: elven.ref, value: 1 },
        { code: 'magic-bonus', ref: 'plus-1', value: 1 },
      ],
    });
  });

  it('a arma que sempre dá CA é citada, as outras não', () => {
    const weapon = (id: string) => ({ ref: id, id, category: 'weapon', ac: null });
    expect(suggest([weapon('longsword'), weapon('staff-of-power'), LEATHER])).toMatchObject({
      total: 14,
      notCounted: [{ code: 'magic-bonus', ref: 'staff-of-power', value: 2 }],
    });
  });

  it('escudo sem treino: em 2024 não soma, em 2014 (e sem edição) soma', () => {
    const untrained = { shieldTraining: false };
    const magic = { ...SHIELD, id: '2-shield' };
    expect(suggest([LEATHER, magic], { ...untrained, edition: '2024' })).toMatchObject({
      total: 14,
      notCounted: [{ code: 'shield-untrained', ref: SHIELD.ref }],
    });
    expect(total([LEATHER, SHIELD], { ...untrained, edition: '2014' })).toBe(16);
    expect(total([LEATHER, SHIELD], { ...untrained, edition: undefined })).toBe(16);
  });
});

const FORMULAS = ['barbarian', 'monk', 'draconic-2014', 'draconic-2024'] as const;

describe('fórmulas de classe sem armadura', () => {
  // Dexterity +3, Constitution +2, Wisdom +4, Charisma +1
  const scores = { DEX: 16, CON: 14, WIS: 18, CHA: 12 };

  it.each([
    ['barbarian', 15, 17],
    // With a shield the monk is back to 10 + Dexterity
    ['monk', 17, 15],
    ['draconic-2014', 16, 18],
    ['draconic-2024', 14, 16],
  ] as const)('%s: %i, e com escudo %i', (formula, bare, withShield) => {
    expect(total([], { ...scores, formulas: [formula] })).toBe(bare);
    expect(total([SHIELD], { ...scores, formulas: [formula] })).toBe(withShield);
  });

  it.each(FORMULAS)('%s não vale com armadura, nem é citada', (formula) => {
    for (const worn of [[LEATHER], [BREASTPLATE, SHIELD], [PLATE]])
      expect(suggest(worn, { ...scores, formulas: [formula] })).toEqual(suggest(worn, scores));
  });

  it('as partes dizem a fórmula e de que atributo vem cada número', () => {
    expect(suggest([SHIELD], { ...scores, formulas: ['barbarian'] })).toEqual({
      known: true,
      total: 17,
      parts: [
        { source: 'formula', formula: 'barbarian', value: 10 },
        { source: 'dexterity', value: 3 },
        { source: 'ability', ability: 'CON', value: 2 },
        { source: 'shield', ref: SHIELD.ref, value: 2 },
      ],
      notCounted: [],
    });
    expect(suggest([], { ...scores, formulas: ['draconic-2014'] })).toMatchObject({
      parts: [{ source: 'formula', formula: 'draconic-2014', value: 13 }, { source: 'dexterity' }],
    });
  });

  it('o monge com escudo perde a fórmula e a tela diz qual, mesmo quando o escudo não soma', () => {
    const gap = { code: 'formula-without-shield', formula: 'monk' };
    const monk = { ...scores, formulas: ['monk'] as const };
    expect(suggest([SHIELD], monk)).toMatchObject({ notCounted: [gap] });
    expect(suggest([SHIELD], { ...monk, edition: '2024', shieldTraining: false })).toMatchObject({
      total: 13,
      notCounted: [gap, { code: 'shield-untrained', ref: SHIELD.ref }],
    });
  });

  it('entre duas fórmulas fica a maior, sem somar, e a outra é citada com o total dela', () => {
    const both = ['barbarian', 'monk'] as const;
    for (const formulas of [both, both.toReversed()]) {
      expect(suggest([], { ...scores, formulas })).toMatchObject({
        total: 17,
        notCounted: [{ code: 'lower-formula', formula: 'barbarian', total: 15 }],
      });
    }
    expect(
      suggest([SHIELD], { ...scores, formulas: ['barbarian', 'draconic-2014'] }),
    ).toMatchObject({
      total: 18,
      // The shield counts in both: 10 + 3 + 2 + 2
      notCounted: [{ code: 'lower-formula', formula: 'barbarian', total: 17 }],
    });
  });

  it('fórmula pior que 10 + Destreza não baixa a CA; no empate, vale a da classe', () => {
    expect(suggest([], { CON: 6, formulas: ['barbarian'] })).toEqual({
      known: true,
      total: 13,
      parts: [
        { source: 'unarmored', value: 10 },
        { source: 'dexterity', value: 3 },
      ],
      notCounted: [{ code: 'lower-formula', formula: 'barbarian', total: 11 }],
    });
    expect(suggest([], { formulas: ['barbarian'] })).toMatchObject({
      total: 13,
      parts: [{ source: 'formula' }, { source: 'dexterity' }, { source: 'ability', value: 0 }],
      notCounted: [],
    });
  });
});

describe('propriedades', () => {
  const score = fc.integer({ min: 1, max: 30 });
  const scores = fc.record({ DEX: score, CON: score, WIS: score, CHA: score });
  const formulas = fc.subarray([...FORMULAS]);
  const worn = fc.constantFrom<ArmorItem[][]>(
    [],
    [SHIELD],
    [LEATHER],
    [BREASTPLATE],
    [PLATE],
    [LEATHER, SHIELD],
  );

  it('o total é a soma das partes, e mais Destreza nunca baixa a CA', () => {
    fc.assert(
      fc.property(worn, scores, formulas, (equipped, abilities, has) => {
        const result = suggest(equipped, { ...abilities, formulas: has });
        if (!result.known) return false;
        const sum = result.parts.reduce((all, { value }) => all + value, 0);
        const more = total(equipped, { ...abilities, DEX: abilities.DEX + 1, formulas: has })!;
        return result.total === sum && more >= result.total;
      }),
    );
  });

  it('as bases nunca se somam: com várias fórmulas, o total é o da melhor sozinha', () => {
    fc.assert(
      fc.property(worn, scores, formulas, (equipped, abilities, has) => {
        const alone = [[], ...has.map((formula) => [formula])].map((one) =>
          total(equipped, { ...abilities, formulas: one })!,
        );
        expect(total(equipped, { ...abilities, formulas: has })).toBe(Math.max(...alone));
      }),
    );
  });

  it('há sempre uma base só', () => {
    fc.assert(
      fc.property(worn, scores, formulas, (equipped, abilities, has) => {
        const result = suggest(equipped, { ...abilities, formulas: has });
        const bases = ['unarmored', 'formula', 'armor'];
        expect(
          result.known && result.parts.filter(({ source }) => bases.includes(source)),
        ).toHaveLength(1);
      }),
    );
  });

  it('a ordem dos itens não muda nada', () => {
    fc.assert(
      fc.property(scores, (abilities) => {
        expect(suggest([SHIELD, BREASTPLATE], abilities)).toEqual(
          suggest([BREASTPLATE, SHIELD], abilities),
        );
      }),
    );
  });
});
