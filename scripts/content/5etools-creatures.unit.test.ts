import { describe, expect, it } from 'vitest';

import {
  type FiveToolsCreature,
  challengeValue,
  isSameBlockAsAnother,
  toCreature,
  unusedSrdFixes,
} from './5etools-creatures';

/** A plain 5etools stat block; each test changes only the field it is about. */
const creature = (fields: Partial<FiveToolsCreature> = {}): FiveToolsCreature => ({
  name: 'Test Beast',
  source: 'MM',
  size: ['M'],
  type: 'beast',
  alignment: ['U'],
  ac: [12],
  hp: { average: 11, formula: '2d8 + 2' },
  speed: { walk: 30 },
  str: 10,
  dex: 12,
  con: 12,
  int: 2,
  wis: 10,
  cha: 5,
  passive: 10,
  cr: '1/4',
  action: [{ name: 'Bite', entries: ['{@atk mw} {@hit 3} to hit, reach 5 ft., one target.'] }],
  ...fields,
});

describe('criaturas do 5etools', () => {
  it('números viram dados; as linhas impressas ficam no texto', () => {
    const { data, text } = toCreature(creature(), 'srd-5.1');
    expect(data).toEqual({
      id: 'test-beast',
      size: ['M'],
      type: 'beast',
      armorClass: [12],
      hitPoints: { average: 11, formula: '2d8 + 2' },
      speed: { walk: 30 },
      abilities: { STR: 10, DEX: 12, CON: 12, INT: 2, WIS: 10, CHA: 5 },
      passivePerception: 10,
      challenge: '1/4',
      xp: 50,
    });
    expect(text).toMatchObject({ name: 'Test Beast', alignment: 'unaligned', speed: '30 ft.' });
  });

  it('a CA com condição guarda os dois números e imprime a linha (Ankheg)', () => {
    const { data, text } = toCreature(
      creature({
        ac: [
          { ac: 14, from: ['natural armor'] },
          { ac: 11, condition: 'while prone' },
        ],
      }),
      'srd-5.1',
    );
    expect(data.armorClass).toEqual([14, 11]);
    expect(text.armorClass).toBe('14 (natural armor), 11 while prone');
  });

  it('o enxame guarda o tamanho de quem o forma', () => {
    const { data } = toCreature(creature({ type: { type: 'beast', swarmSize: 'T' } }), 'srd-5.1');
    expect(data).toMatchObject({ type: 'beast', swarmSize: 'T' });
  });

  it('o prefixo escondido da etiqueta não é impresso (Drow: "humanoid (elf)")', () => {
    const { data } = toCreature(
      creature({
        type: { type: 'humanoid', tags: [{ tag: 'elf', prefix: 'drow', prefixHidden: true }] },
      }),
      'srd-5.1',
    );
    expect(data.tags).toEqual(['elf']);
  });

  it('o sentido com condição guarda a primeira distância e imprime a linha (Grimlock)', () => {
    const sense = 'blindsight 30 ft. or 10 ft. while deafened (blind beyond this radius)';
    const { data, text } = toCreature(creature({ senses: [sense] }), 'srd-5.1');
    expect(data.senses).toEqual({ blindsight: 30 });
    expect(text.senses).toBe(sense);
  });

  it('resistência com condição fica separada da que vale sempre', () => {
    const { data, text } = toCreature(
      creature({
        resist: [
          'cold',
          {
            resist: ['bludgeoning', 'piercing', 'slashing'],
            note: 'from nonmagical attacks',
            cond: true,
          },
        ],
      }),
      'srd-5.1',
    );
    expect(data.damageResistances).toEqual({
      always: ['cold'],
      conditional: ['bludgeoning', 'piercing', 'slashing'],
    });
    expect(text.damageResistances).toBe(
      'cold; bludgeoning, piercing, and slashing from nonmagical attacks',
    );
  });

  it('o que o SRD imprime antes da errata do Monster Manual vale (Duergar, Quasit)', () => {
    const duergar = toCreature(
      creature({ name: 'Duergar', hp: { average: 26, formula: '4d8 + 4' } }),
      'srd-5.1',
    );
    expect(duergar.data.hitPoints).toEqual({ average: 26, formula: '4d8 + 8' });

    const quasit = toCreature(
      creature({
        name: 'Quasit',
        type: { type: 'fiend', tags: ['demon'] },
        action: [{ name: 'Claw (Bite in Beast Form)', entries: ['Text.'] }],
      }),
      'srd-5.1',
    );
    expect(quasit.data.tags).toEqual(['demon', 'shapechanger']);
    expect(quasit.text.actions?.[0].name).toBe('Claws (Bite in Beast Form)');
  });

  it('a correção para quando o 5etools já não tem o valor que ela troca', () => {
    expect(() =>
      toCreature(creature({ name: 'Duergar', hp: { average: 26, formula: '4d8 + 6' } }), 'srd-5.1'),
    ).toThrow('hp is no longer the one the SRD fix replaces');
  });

  it('a caixa de variante que o SRD imprime entra; a de livro pago fica fora', () => {
    const rat = toCreature(
      creature({
        name: 'Giant Rat',
        variant: [
          {
            type: 'variant',
            name: 'Diseased Giant Rats',
            entries: [
              'Some giant rats carry vile diseases that they spread with their bites.',
              'Bite.',
            ],
          },
          { type: 'variant', name: 'Imp Familiar', entries: ['Not in the SRD.'] },
        ],
      }),
      'srd-5.1',
    );
    expect(rat.text.variants?.map((v) => v.name)).toEqual(['Diseased Giant Rats']);
    expect(rat.text.variants?.[0].description).toContain(
      'A diseased giant rat has a challenge rating of 1/8 (25 XP)',
    );
  });

  it('a lista de magias que o 5etools esconde não é impressa (mefites: "1/Day")', () => {
    const { text } = toCreature(
      creature({
        spellcasting: [
          {
            name: 'Innate Spellcasting (1/Day)',
            type: 'spellcasting',
            headerEntries: ['The mephit can innately cast {@spell sleep}.'],
            will: ['{@spell sleep}'],
            ability: 'cha',
            hidden: ['will'],
          },
        ],
      }),
      'srd-5.1',
    );
    expect(text.traits?.[0].description).toBe('The mephit can innately cast {@spell sleep}.');
  });

  it('correção de um bloco que o 5etools renomeou para a importação', () => {
    expect(() =>
      toCreature(
        creature({ name: 'Bandit', action: [{ name: 'Crossbow', entries: ['Text.'] }] }),
        'srd-5.1',
      ),
    ).toThrow('Bandit:Light Crossbow');
    expect(() =>
      toCreature(
        creature({
          name: 'Quasit',
          type: { type: 'fiend', tags: ['demon'] },
          action: [{ name: 'Claws (Bite in Beast Form)', entries: ['Text.'] }],
        }),
        'srd-5.1',
      ),
    ).toThrow('Quasit:Claw (Bite in Beast Form)');
  });

  it('o enxame da caixa de variante aponta para a criatura de base', () => {
    const { data } = toCreature(creature({ name: 'Swarm of Beetles' }), 'srd-5.1');
    expect(data.variantOf).toBe('swarm-of-insects');
  });

  it('campo, caixa de variante ou cabeçalho lendário sem ações param a importação', () => {
    expect(() => toCreature(creature({ foo: 1 } as never), 'srd-5.1')).toThrow(
      "fields the importer doesn't know: foo",
    );
    expect(() =>
      toCreature(
        creature({ variant: [{ type: 'variant', name: 'Unknown Box', entries: [] }] }),
        'srd-5.1',
      ),
    ).toThrow('variant box "Unknown Box"');
    expect(() => toCreature(creature({ legendaryActions: 3 }), 'srd-5.1')).toThrow(
      'legendary actions',
    );
  });

  it('ações lendárias: o número, o parágrafo que o SRD imprime e os blocos', () => {
    const dragon = toCreature(
      creature({
        name: 'Adult Test Dragon',
        legendary: [{ name: 'Detect', entries: ['The dragon makes a Wisdom (Perception) check.'] }],
      }),
      'srd-5.1',
    );
    expect(dragon.data.legendaryActions).toBe(3);
    expect(dragon.text.legendaryIntro).toBe(
      "The dragon can take 3 legendary actions, choosing from the options below. Only one legendary action option can be used at a time and only at the end of another creature's turn. The dragon regains spent legendary actions at the start of its turn.",
    );
    expect(dragon.text.legendaryActions?.map((b) => b.name)).toEqual(['Detect']);
  });

  it('alinhamento com chance sai como o SRD imprime (Gigante das Nuvens)', () => {
    const { text } = toCreature(
      creature({
        alignment: [
          { alignment: ['N', 'G'], chance: 50 },
          { alignment: ['N', 'E'], chance: 50 },
        ],
      }),
      'srd-5.1',
    );
    expect(text.alignment).toBe('neutral good (50%) or neutral evil (50%)');
  });

  it('o Avatar da Morte: PV em palavras e ND "—", sem número', () => {
    const { data, text } = toCreature(
      creature({
        name: 'Avatar of Death',
        hp: { special: 'half the hit point maximum of its summoner' },
        cr: undefined,
        trait: [{ name: 'Turn Immunity', entries: ['Not in the SRD.'] }],
      }),
      'srd-5.1',
    );
    expect(data.hitPoints).toBeUndefined();
    expect(data.challenge).toBeUndefined();
    expect(data.xp).toBe(0);
    expect(text.hitPoints).toBe('half the hit point maximum of its summoner');
    // A block the SRD doesn't print is left out
    expect(text.traits).toBeUndefined();
  });

  it('o ND no coven é de uma caixa que o SRD 5.1 não imprime', () => {
    const { data } = toCreature(
      creature({
        cr: { cr: '3', coven: '5' },
        variant: [{ type: 'variant', name: 'Hag Covens', entries: ['x'] }],
      }),
      'srd-5.1',
    );
    expect(data.challenge).toBe('3');
    expect(data.challengeInCoven).toBeUndefined();
  });

  it('o sentido só numa forma guarda a distância (Homem-rato)', () => {
    const { data } = toCreature(
      creature({ senses: ['darkvision 60 ft. (rat form only)'] }),
      'srd-5.1',
    );
    expect(data.senses).toEqual({ darkvision: 60 });
  });

  it('Súcubo e Íncubo são um bloco só no SRD 5.1', () => {
    expect(isSameBlockAsAnother('Incubus', 'srd-5.1')).toBe(true);
    expect(isSameBlockAsAnother('Succubus', 'srd-5.1')).toBe(false);
    const { data, text } = toCreature(creature({ name: 'Succubus' }), 'srd-5.1');
    expect(data.id).toBe('succubus-incubus');
    expect(text.name).toBe('Succubus/Incubus');
  });

  it('sem ND (Avatar da Morte) fica depois de todas as partes', () => {
    expect(challengeValue({ name: 'Avatar of Death' })).toBe(Infinity);
    expect(challengeValue({ name: 'X', cr: '1/8' })).toBe(0.125);
  });

  it('correção de criatura que o 5etools já não tem é apontada', () => {
    expect(unusedSrdFixes('srd-5.1', ['Duergar'])).toContain('Imp');
    expect(unusedSrdFixes('srd-5.1', ['Duergar'])).not.toContain('Duergar');
  });
});
