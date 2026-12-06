import { describe, expect, it, vi } from 'vitest';

import {
  itemDataSchema,
  itemTextSchema,
  itemTranslationSchema,
} from '@shared/systems/dnd5e/content/item.schema';

import { loadSources } from './load-source';

vi.mock('server-only', () => ({}));

const items = loadSources(
  'item',
  { data: itemDataSchema, text: itemTextSchema, translation: itemTranslationSchema },
  (value) => value,
);

const bySource = (source: string) => {
  const found = items.find((s) => s.source === source);
  if (!found) throw new Error(`no ${source}`);
  return found;
};

const POISONS = [
  'assassin-s-blood',
  'burnt-othur-fumes',
  'crawler-mucus',
  'essence-of-ether',
  'malice',
  'midnight-tears',
  'oil-of-taggit',
  'pale-tincture',
  'purple-worm-poison',
  'serpent-venom',
  'torpor',
  'truth-serum',
  'wyvern-poison',
];

// The 14th poison has one name per SRD: Drow Poison (5.1) became Spider's Sting (5.2.1)
const POISONS_BY_SOURCE: Record<string, string[]> = {
  'srd-5.1': [...POISONS, 'drow-poison'].sort(),
  'srd-5.2': [...POISONS, 'spider-s-sting'].sort(),
};

// SRD 5.1 "Potions of Healing" and "Spell Scroll" tables; SRD 5.2.1 pp. 236 and 244
const RARITY_BY_SOURCE: Record<string, Record<string, string>> = {
  'srd-5.1': {
    'potion-of-greater-healing': 'uncommon',
    'potion-of-healing': 'common',
    'potion-of-superior-healing': 'rare',
    'potion-of-supreme-healing': 'very-rare',
    'spell-scroll-1st-level': 'common',
    'spell-scroll-2nd-level': 'uncommon',
    'spell-scroll-3rd-level': 'uncommon',
    'spell-scroll-4th-level': 'rare',
    'spell-scroll-5th-level': 'rare',
    'spell-scroll-6th-level': 'very-rare',
    'spell-scroll-7th-level': 'very-rare',
    'spell-scroll-8th-level': 'very-rare',
    'spell-scroll-9th-level': 'legendary',
    'spell-scroll-cantrip': 'common',
  },
  'srd-5.2': {
    'potion-of-healing': 'common',
    'potion-of-healing-greater': 'uncommon',
    'potion-of-healing-superior': 'rare',
    'potion-of-healing-supreme': 'very-rare',
    'spell-scroll-cantrip': 'common',
    'spell-scroll-level-1': 'common',
    'spell-scroll-level-2': 'uncommon',
    'spell-scroll-level-3': 'uncommon',
    'spell-scroll-level-4': 'rare',
    'spell-scroll-level-5': 'rare',
    'spell-scroll-level-6': 'very-rare',
    'spell-scroll-level-7': 'very-rare',
    'spell-scroll-level-8': 'very-rare',
    'spell-scroll-level-9': 'legendary',
  },
};

const SHIPS = ['galley', 'keelboat', 'longship', 'rowboat', 'sailing-ship', 'warship'];

// The sheet doesn't read rarity or poison type yet (it comes last): this keeps a bad hand edit out of CI
describe.each(['srd-5.1', 'srd-5.2'])('itens do livro do mestre no %s', (source) => {
  const { data, texts } = bySource(source);

  it('os 14 venenos do SRD, cada um com o tipo', () => {
    const poisons = data.filter((i) => i.poisonType);
    expect(poisons.map((i) => i.id)).toEqual(POISONS_BY_SOURCE[source]);
    expect(poisons.filter((i) => i.category !== 'gear' || !i.value)).toEqual([]);
  });

  it('os seis navios', () => {
    const vehicles = new Set(data.filter((i) => i.category === 'vehicle').map((i) => i.id));
    expect(SHIPS.filter((id) => !vehicles.has(id))).toEqual([]);
  });

  it('a Poção de Cura e o Pergaminho de Magia têm a raridade da tabela do SRD', () => {
    const rarities = Object.fromEntries(data.filter((i) => i.rarity).map((i) => [i.id, i.rarity]));
    expect(rarities).toMatchObject(RARITY_BY_SOURCE[source]);
  });

  it('só item mágico tem sintonização ou cargas', () => {
    expect(data.filter((i) => (i.attunement || i.charges) && !i.rarity)).toEqual([]);
  });

  it('a Poção de Cura custa 50 po e pesa meia libra', () => {
    expect(data.find((i) => i.id === 'potion-of-healing')).toMatchObject({
      value: 5000,
      weight: 0.5,
    });
  });

  it('os textos não trazem os nomes que o SRD trocou', () => {
    const all = JSON.stringify(texts);
    expect(all).not.toMatch(/lolth|carrion/i);
    expect(texts['crawler-mucus'].name).toBe('Crawler Mucus');
  });
});

describe('nomes do SRD 5.2.1 que não são os do 5etools', () => {
  const { texts } = bySource('srd-5.2');

  it("Spider's Sting e as poções pela tabela", () => {
    expect(texts['spider-s-sting'].name).toBe("Spider's Sting");
    expect(texts['potion-of-healing-greater'].name).toBe('Potion of Healing (greater)');
    expect(texts['potion-of-healing-superior'].name).toBe('Potion of Healing (superior)');
    expect(texts['potion-of-healing-supreme'].name).toBe('Potion of Healing (supreme)');
  });
});

// #280, part 2: a fixed sample, checked against the SRD 5.1 and 5.2.1 PDFs
describe.each(['srd-5.1', 'srd-5.2'])(
  'poções, anéis, varinhas, bastões e cajados no %s',
  (source) => {
    const { data, texts } = bySource(source);
    const item = (id: string) => data.find((i) => i.id === id);

    it('o Anel de Proteção é raro e pede sintonização', () => {
      expect(item('ring-of-protection')).toEqual({
        id: 'ring-of-protection',
        category: 'other',
        rarity: 'rare',
        attunement: true,
      });
    });

    it('a Varinha de Mísseis Mágicos tem 7 cargas e recupera 1d6 + 1 ao amanhecer', () => {
      expect(item('wand-of-magic-missiles')).toMatchObject({
        rarity: 'uncommon',
        charges: 7,
        recharge: { at: 'dawn', amount: '1d6 + 1' },
      });
      expect(item('wand-of-magic-missiles')).not.toHaveProperty('attunement');
    });

    it('o Cajado dos Magos é um bordão lendário com 50 cargas, só para conjuradores', () => {
      expect(item('staff-of-the-magi')).toMatchObject({
        category: 'weapon',
        damage: { dice: '1d6', type: 'bludgeoning' },
        rarity: 'legendary',
        attunement: true,
        charges: 50,
        recharge: { at: 'dawn', amount: '4d6 + 2' },
      });
      expect(texts['staff-of-the-magi'].attunementBy).toBe('by a sorcerer, warlock, or wizard');
    });

    it('a variante genérica não vira um item por arma base', () => {
      expect(item('flame-tongue-longsword')).toBeUndefined();
    });
  },
);

// What a generic variant accepts as base, when it lists them
const onlyOf = (item?: { appliesTo?: object }) =>
  item?.appliesTo && 'only' in item.appliesTo ? (item.appliesTo.only as string[]) : [];

// #280, part 3: a fixed sample, checked against the SRD 5.1 and 5.2.1 PDFs
describe.each(['srd-5.1', 'srd-5.2'])('armas e armaduras mágicas no %s', (source) => {
  const { data, texts } = bySource(source);
  const item = (id: string) => data.find((i) => i.id === id);

  it('a Lâmina Solar é uma espada longa rara que causa dano radiante e pede sintonização', () => {
    expect(item('sun-blade')).toMatchObject({
      category: 'weapon',
      damage: { dice: '1d8', type: 'radiant' },
      versatile: '1d10',
      rarity: 'rare',
      attunement: true,
    });
  });

  it('a Armadura +2 é um item só, muito rara, feito de qualquer armadura', () => {
    expect(item('2-armor')).toEqual({
      id: '2-armor',
      category: 'armor',
      rarity: 'very-rare',
      appliesTo: { kind: 'armor' },
    });
    expect(texts['2-armor'].name).toBe('+2 Armor');
  });

  it('a Língua Flamejante não tem dano próprio: vem da arma base', () => {
    expect(item('flame-tongue')).toMatchObject({ category: 'weapon', rarity: 'rare' });
    expect(item('flame-tongue')).not.toHaveProperty('damage');
    expect(onlyOf(item('flame-tongue'))).toContain('longsword');
  });

  it('toda base listada existe no mesmo arquivo e é do tipo da variante', () => {
    for (const variant of data.filter((i) => i.appliesTo)) {
      const {
        kind,
        only = [],
        except = [],
      } = variant.appliesTo as {
        kind: string;
        only?: string[];
        except?: string[];
      };
      for (const id of [...only, ...except]) {
        expect(item(id)?.category, `${variant.id} -> ${id}`).toBe(kind);
      }
    }
  });
});

describe('a Língua Flamejante segue o livro de cada edição', () => {
  it('2014: qualquer espada; 2024: qualquer arma corpo a corpo', () => {
    const sword51 = bySource('srd-5.1').data.find((i) => i.id === 'flame-tongue');
    const melee52 = bySource('srd-5.2').data.find((i) => i.id === 'flame-tongue');
    expect(onlyOf(sword51)).not.toContain('mace');
    expect(onlyOf(melee52)).toContain('mace');
  });
});

// #280, part 4: a fixed sample, checked against the SRD 5.1 and 5.2.1 PDFs
describe.each(['srd-5.1', 'srd-5.2'])('itens maravilhosos no %s', (source) => {
  const { data, texts } = bySource(source);
  const item = (id: string) => data.find((i) => i.id === id);

  it('a Bolsa Guardiã é um maravilhoso incomum, sem sintonização', () => {
    expect(item('bag-of-holding')).toMatchObject({ category: 'other', rarity: 'uncommon' });
    expect(item('bag-of-holding')?.attunement).toBeUndefined();
  });

  it('cada Pedra Ioun é um item, com a raridade da sua linha e sintonização', () => {
    const ioun = data.filter((i) => i.id.startsWith('ioun-stone-'));
    expect(ioun).toHaveLength(14);
    expect(item('ioun-stone-mastery')).toMatchObject({ rarity: 'legendary', attunement: true });
    expect(texts['ioun-stone-mastery'].name).toBe('Ioun Stone, Mastery');
  });

  it('a trompa de Valhala é um instrumento', () => {
    expect(item('horn-of-valhalla-iron')).toMatchObject({
      category: 'instrument',
      rarity: 'legendary',
    });
  });

  it('nenhum texto diz DM nem traz os nomes que o SRD trocou', () => {
    const all = JSON.stringify(texts);
    expect(all).not.toMatch(/\bDM\b|Dungeon Master|Kwalish|Krynn|Takhisis|Harvesting/);
    // 2014 sends the horn's spirits back to Valhalla; 2024, to Ysgard
    expect(texts['horn-of-valhalla-iron'].description).toContain(
      source === 'srd-5.1' ? 'Valhalla after 1 hour' : 'Ysgard after 1 hour',
    );
  });
});

describe('maravilhosos que só uma edição tem ou nomeia diferente', () => {
  it('2014: a Barda é armadura comum, sem raridade, de qualquer armadura', () => {
    const barding = bySource('srd-5.1').data.find((i) => i.id === 'barding');
    expect(barding).toMatchObject({ category: 'armor', appliesTo: { kind: 'armor' } });
    expect(barding?.rarity).toBeUndefined();
  });

  it('2024: os nomes do SRD 5.2.1 (Dragon Orb, Mysterious Deck, Belt of Giant Strength (hill))', () => {
    const { data, texts } = bySource('srd-5.2');
    expect(texts['dragon-orb'].name).toBe('Dragon Orb');
    expect(texts['mysterious-deck'].name).toBe('Mysterious Deck');
    expect(texts['belt-of-giant-strength-hill'].name).toBe('Belt of Giant Strength (hill)');
    expect(data.find((i) => i.id === 'belt-of-giant-strength-hill')?.rarity).toBe('rare');
    expect(data.find((i) => i.id === 'barding')).toBeUndefined();
  });
});
