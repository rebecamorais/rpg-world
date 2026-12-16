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

const suggest = (equipped: ArmorItem[], fields: Partial<ArmorClassRequest> = {}) =>
  suggestArmorClass({
    equipped,
    dexterity: 16,
    edition: '2014',
    shieldTraining: true,
    features: [],
    ...fields,
  });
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
    expect([16, 14, 10, 6].map((dexterity) => total(equipped, { edition, dexterity }))).toEqual(
      totals,
    );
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
    expect(suggest([BREASTPLATE], { dexterity: 14 })).toMatchObject({
      parts: [{ source: 'armor' }, { source: 'dexterity', value: 2 }],
    });
    const atLimit = suggest([BREASTPLATE], { dexterity: 14 });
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
    expect(suggest([elven, shield], { dexterity: 10 })).toMatchObject({
      // The +1 shield has no number in the books: the sum takes the common shield's
      total: 15,
      notCounted: [
        { code: 'magic-bonus', ref: elven.ref, value: 1 },
        { code: 'magic-bonus', ref: 'plus-1', value: 1 },
      ],
    });
  });

  it.each(['unarmored-defense', 'draconic-bloodline', 'draconic-sorcery'])(
    'a fórmula de %s, só sem armadura',
    (feature) => {
      const features = ['rage', feature];
      expect(suggest([SHIELD], { features })).toMatchObject({
        total: 15,
        notCounted: [{ code: 'class-formula', feature }],
      });
      expect(suggest([LEATHER], { features })).toMatchObject({ notCounted: [] });
    },
  );

  it('a Defesa sem Armadura do monge não vale com escudo; a do bárbaro vale', () => {
    const features = ['unarmored-defense'];
    const gap = [{ code: 'class-formula', feature: 'unarmored-defense' }];
    expect(suggest([SHIELD], { features, classId: 'monk' })).toMatchObject({ notCounted: [] });
    expect(suggest([], { features, classId: 'monk' })).toMatchObject({ notCounted: gap });
    expect(suggest([SHIELD], { features, classId: 'barbarian' })).toMatchObject({
      notCounted: gap,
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

describe('propriedades', () => {
  const dexterity = fc.integer({ min: 1, max: 30 });
  const worn = fc.constantFrom<ArmorItem[][]>(
    [],
    [LEATHER],
    [BREASTPLATE],
    [PLATE],
    [LEATHER, SHIELD],
  );

  it('o total é a soma das partes, e mais Destreza nunca baixa a CA', () => {
    fc.assert(
      fc.property(worn, dexterity, (equipped, dex) => {
        const result = suggest(equipped, { dexterity: dex });
        if (!result.known) return false;
        const sum = result.parts.reduce((all, { value }) => all + value, 0);
        return result.total === sum && total(equipped, { dexterity: dex + 1 })! >= result.total;
      }),
    );
  });

  it('a ordem dos itens não muda nada', () => {
    fc.assert(
      fc.property(dexterity, (dex) => {
        const fields = { dexterity: dex };
        expect(suggest([SHIELD, BREASTPLATE], fields)).toEqual(
          suggest([BREASTPLATE, SHIELD], fields),
        );
      }),
    );
  });
});
