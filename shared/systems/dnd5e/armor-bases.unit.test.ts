import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { MAGIC_ARMOR_BONUS, acceptsArmorBase, armorBonusOf, armorTypeOf } from './armor-bases';

interface BookItem {
  id: string;
  category: string;
  ac?: number;
}

const itemsOf = (source: string): BookItem[] =>
  JSON.parse(readFileSync(path.join(process.cwd(), `content/dnd5e/${source}/items.json`), 'utf8'));

/** The Armor table, the same in the SRD 5.1 (pp. 63-64) and the SRD 5.2.1 (p. 92). */
const BOOK_TABLE = {
  'padded-armor': ['light', 11],
  'leather-armor': ['light', 11],
  'studded-leather-armor': ['light', 12],
  'hide-armor': ['medium', 12],
  'chain-shirt': ['medium', 13],
  'scale-mail': ['medium', 14],
  breastplate: ['medium', 14],
  'half-plate-armor': ['medium', 15],
  'ring-mail': ['heavy', 14],
  'chain-mail': ['heavy', 16],
  'splint-armor': ['heavy', 17],
  'plate-armor': ['heavy', 18],
  shield: ['shield', 2],
} as const;

describe.each(['srd-5.1', 'srd-5.2'])('armaduras do %s', (source) => {
  const items = itemsOf(source);

  it('a tabela do livro: tipo e CA', () => {
    const found = Object.fromEntries(
      items
        .filter(({ id }) => id in BOOK_TABLE)
        .map((item) => [item.id, [armorTypeOf(item), item.ac]]),
    );
    expect(found).toEqual(BOOK_TABLE);
  });

  it('toda armadura e todo escudo com CA têm tipo', () => {
    const untyped = items
      .filter(({ category, ac }) => (category === 'armor' || category === 'shield') && ac)
      .filter((item) => !armorTypeOf(item))
      .map(({ id }) => id);
    expect(untyped).toEqual([]);
  });

  it('a armadura mágica feita de uma só tem o tipo e a CA da armadura de que é feita', () => {
    const madeOf: Record<string, string> = {
      'glamoured-studded-leather': 'studded-leather-armor',
      'elven-chain': 'chain-shirt',
      'armor-of-invulnerability': 'plate-armor',
      'armor-of-vulnerability-bludgeoning': 'plate-armor',
      'armor-of-vulnerability-piercing': 'plate-armor',
      'armor-of-vulnerability-slashing': 'plate-armor',
      'demon-armor': 'plate-armor',
      'dwarven-plate': 'plate-armor',
      'plate-armor-of-etherealness': 'plate-armor',
    };
    const magic = items.filter(
      ({ id, category, ac }) => category === 'armor' && ac && !(id in BOOK_TABLE),
    );
    expect(magic.length).toBeGreaterThan(0);
    for (const item of magic) {
      const base = item.id.endsWith('-dragon-scale-mail') ? 'scale-mail' : madeOf[item.id];
      expect([armorTypeOf(item), item.ac], item.id).toEqual(
        BOOK_TABLE[base as keyof typeof BOOK_TABLE],
      );
    }
  });

  it('a que não diz de que armadura é feita não tem tipo', () => {
    const open = items.filter(({ category, ac }) => category === 'armor' && !ac);
    expect(open.map(({ id }) => id)).toContain('1-armor');
    expect(open.map(armorTypeOf).filter(Boolean)).toEqual([]);
  });

  it('o escudo +1 é um escudo, mesmo sem o número', () => {
    expect(armorTypeOf(items.find(({ id }) => id === '1-shield')!)).toBe('shield');
  });

  it('o bônus da armadura mágica é o que o texto dela diz', () => {
    const texts = JSON.parse(
      readFileSync(path.join(process.cwd(), `content/dnd5e/${source}/i18n/en/items.json`), 'utf8'),
    ) as Record<string, { description?: string }>;
    const ids = items
      .filter(({ category }) => ['armor', 'shield', 'weapon'].includes(category))
      .map(({ id }) => id);
    const bonusInText = ids.flatMap((id) => {
      const match = texts[id]?.description?.match(
        /\+(\d) bonus to (?:\{@variantrule )?(?:AC|Armor Class)/,
      );
      return match ? [[id, Number(match[1])]] : [];
    });
    // Only against ranged attacks; split by the wielder each turn
    const apart = ['arrow-catching-shield', 'defender'];
    for (const [id, bonus] of bonusInText) {
      if (apart.includes(id as string)) expect(MAGIC_ARMOR_BONUS).not.toHaveProperty(id as string);
      else expect([id, MAGIC_ARMOR_BONUS[id as string]]).toEqual([id, bonus]);
    }
    const said = bonusInText.map(([id]) => id);
    const unsaid = ids.filter((id) => id in MAGIC_ARMOR_BONUS && !said.includes(id));
    expect(unsaid).toEqual([]);
  });
});

it.each([
  ['uma arma', { id: 'longsword', category: 'weapon', ac: null }],
  ['uma armadura desconhecida', { id: 'bone-armor', category: 'armor', ac: 13 }],
  ['um nome herdado de objeto', { id: 'constructor', category: 'armor', ac: 13 }],
  ['um equipamento com o id de uma armadura', { id: 'chain-mail', category: 'gear', ac: 16 }],
])('%s não tem tipo de armadura', (_, item) => {
  expect(armorTypeOf(item)).toBeNull();
});

describe('a armadura de que uma armadura mágica genérica pode ser feita', () => {
  const MAIL = { id: 'chain-mail', category: 'armor', ac: 16 };
  const HIDE = { id: 'hide-armor', category: 'armor', ac: 12 };
  const plus1 = { id: '1-armor', category: 'armor', appliesTo: { kind: 'armor' } };

  it('qualquer armadura comum com CA, quando o item não restringe', () => {
    expect(acceptsArmorBase(plus1, MAIL)).toBe(true);
    expect(acceptsArmorBase(plus1, HIDE)).toBe(true);
  });

  it.each([
    ['um escudo', { id: 'shield', category: 'shield', ac: 2 }],
    ['uma armadura mágica', { ...MAIL, id: 'elven-chain', rarity: 'rare' }],
    ['outra variante', { ...MAIL, id: 'barding', appliesTo: { kind: 'armor' } }],
    ['uma armadura sem CA', { id: '2-armor', category: 'armor' }],
  ])('nunca %s', (_, base) => {
    expect(acceptsArmorBase(plus1, base)).toBe(false);
  });

  it('só as que o item lista (`only`), nunca as que ele exclui (`except`)', () => {
    const only = { ...plus1, appliesTo: { kind: 'armor', only: ['chain-mail'] } };
    const except = { ...plus1, appliesTo: { kind: 'armor', except: ['hide-armor'] } };
    expect([acceptsArmorBase(only, MAIL), acceptsArmorBase(only, HIDE)]).toEqual([true, false]);
    expect([acceptsArmorBase(except, MAIL), acceptsArmorBase(except, HIDE)]).toEqual([true, false]);
  });

  it.each([
    ['um escudo mágico', { id: '1-shield', category: 'shield', appliesTo: { kind: 'shield' } }],
    ['uma arma mágica', { id: 'defender', category: 'weapon', appliesTo: { kind: 'weapon' } }],
    ['uma armadura que não é variante', { id: 'dwarven-plate', category: 'armor', ac: 18 }],
    ['uma armadura com regra de arma', { ...plus1, appliesTo: { kind: 'weapon' } }],
  ])('%s não é feito de armadura', (_, variant) => {
    expect(acceptsArmorBase(variant, MAIL)).toBe(false);
  });
});

describe('o bônus de CA de um item', () => {
  it('com e sem sintonização, pelo id e pelo dado do item', () => {
    expect(armorBonusOf({ id: '2-armor' })).toEqual({ value: 2 });
    expect(armorBonusOf({ id: 'red-dragon-scale-mail', attunement: true })).toEqual({
      value: 1,
      attunement: true,
    });
    expect(armorBonusOf({ id: 'chain-mail' })).toBeNull();
    expect(armorBonusOf({ id: 'constructor' })).toBeNull();
  });
});
