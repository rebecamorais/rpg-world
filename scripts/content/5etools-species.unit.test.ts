import { describe, expect, it } from 'vitest';

import {
  type FiveToolsRace,
  type FiveToolsSubrace,
  isSrdSpecies,
  toSpecies,
} from './5etools-species';

const halfElf: FiveToolsRace = {
  name: 'Half-Elf',
  source: 'PHB',
  srd: true,
  size: ['M'],
  speed: { walk: 30 },
  darkvision: 60,
  ability: [{ cha: 2, choose: { from: ['str', 'dex', 'con', 'int', 'wis'], count: 2 } }],
  languageProficiencies: [{ common: true, elvish: true, anyStandard: 1 }],
  entries: [
    { type: 'entries', name: 'Darkvision', entries: ['You can see in the dark.'] },
    {
      type: 'entries',
      name: 'Skill Versatility',
      entries: ['You gain proficiency in two {@skill Perception|PHB} skills.'],
    },
  ],
};

const human: FiveToolsRace = {
  name: 'Human',
  source: 'PHB',
  srd: true,
  size: ['M'],
  speed: 30,
  languageProficiencies: [{ common: true, anyStandard: 1 }],
  entries: [
    { type: 'entries', name: 'Age', entries: ['Humans reach adulthood in their late teens.'] },
  ],
};

const dwarf: FiveToolsRace = {
  name: 'Dwarf',
  source: 'PHB',
  srd: true,
  size: ['M'],
  speed: 25,
  darkvision: 60,
  ability: [{ con: 2 }],
  languageProficiencies: [{ common: true, dwarvish: true }],
  entries: [{ type: 'entries', name: 'Stonecunning', entries: ['Stone.'] }],
};

const subraces: FiveToolsSubrace[] = [
  { raceName: 'Human', raceSource: 'PHB', source: 'PHB', srd: true, ability: [{ str: 1, dex: 1 }] },
  {
    name: 'Hill',
    raceName: 'Dwarf',
    raceSource: 'PHB',
    source: 'PHB',
    srd: true,
    ability: [{ wis: 1 }],
    entries: [{ type: 'entries', name: 'Dwarven Toughness', entries: ['Tough.'] }],
  },
  { name: 'Mountain', raceName: 'Dwarf', raceSource: 'PHB', source: 'PHB', entries: [] },
];

const tiefling2024: FiveToolsRace = {
  name: 'Tiefling',
  source: 'XPHB',
  srd52: true,
  size: ['S', 'M'],
  speed: 30,
  darkvision: 60,
  entries: [{ type: 'entries', name: 'Otherworldly Presence', entries: ['You know a cantrip.'] }],
};

describe('conversão das espécies do 5etools', () => {
  it('só entra o que o 5etools marca como SRD do livro', () => {
    expect(isSrdSpecies(halfElf, 'srd-5.1')).toBe(true);
    expect(isSrdSpecies(halfElf, 'srd-5.2')).toBe(false);
    expect(isSrdSpecies(tiefling2024, 'srd-5.2')).toBe(true);
    expect(isSrdSpecies({ ...tiefling2024, srd52: undefined }, 'srd-5.2')).toBe(false);
  });

  it('id, tamanho, deslocamento e visão no escuro', () => {
    const { data, text } = toSpecies(halfElf, [], 'srd-5.1');
    expect(data).toMatchObject({ id: 'half-elf', size: ['medium'], speed: 30, darkvision: 60 });
    expect(text.name).toBe('Half-Elf');
    expect(toSpecies(tiefling2024, [], 'srd-5.2').data).toMatchObject({
      size: ['small', 'medium'],
      speed: 30,
    });
    expect(toSpecies(human, [], 'srd-5.1').data.darkvision).toBeUndefined();
  });

  it('atributos fixos e escolhidos, idiomas e os extras à parte', () => {
    const { data } = toSpecies(halfElf, [], 'srd-5.1');
    expect(data.abilityBonuses).toEqual({
      fixed: { CHA: 2 },
      choose: { count: 2, amount: 1, from: ['STR', 'DEX', 'CON', 'INT', 'WIS'] },
    });
    expect(data.languages).toEqual({ fixed: ['common', 'elvish'], anyStandard: 1 });
  });

  it('cada traço vira um id, com nome e descrição sem o nome na frente', () => {
    const { data, text } = toSpecies(halfElf, [], 'srd-5.1');
    expect(data.traits).toEqual(['darkvision', 'skill-versatility']);
    expect(text.traits['skill-versatility']).toEqual({
      name: 'Skill Versatility',
      description: 'You gain proficiency in two {@skill Perception|PHB} skills.',
    });
  });

  it('a nota editorial do 5etools ({@note}) sai do traço: não é texto do SRD', () => {
    const elf = {
      ...halfElf,
      entries: [
        {
          type: 'entries',
          name: 'Trance',
          entries: [
            'Elves meditate deeply for 4 hours a day.',
            '{@note If you meditate during a long rest, you finish the rest after only 4 hours.}',
          ],
        },
      ],
    };
    expect(toSpecies(elf, [], 'srd-5.1').text.traits.trance.description).toBe(
      'Elves meditate deeply for 4 hours a day.',
    );
  });

  it('a sub-raça sem nome soma à raça; a com nome entra em subraces; a fora do SRD fica de fora', () => {
    expect(toSpecies(human, subraces, 'srd-5.1').data.abilityBonuses).toEqual({
      fixed: { STR: 1, DEX: 1 },
    });
    const { data, text } = toSpecies(dwarf, subraces, 'srd-5.1');
    expect(data.subraces).toEqual([
      { id: 'hill-dwarf', abilityBonuses: { fixed: { WIS: 1 } }, traits: ['dwarven-toughness'] },
    ]);
    expect(text.subraces?.['hill-dwarf']).toEqual({
      name: 'Hill Dwarf',
      traits: { 'dwarven-toughness': { name: 'Dwarven Toughness', description: 'Tough.' } },
    });
  });

  it('o 2024 não tem atributos, idiomas nem sub-raças', () => {
    const { data, text } = toSpecies(tiefling2024, [], 'srd-5.2');
    expect(data).not.toHaveProperty('abilityBonuses');
    expect(data).not.toHaveProperty('languages');
    expect(data).not.toHaveProperty('subraces');
    expect(text).not.toHaveProperty('subraces');
  });

  it('variações que a conversão não entende são erro, não somem', () => {
    const both = { ...human, ability: [{ str: 1 }] };
    expect(() => toSpecies(both, subraces, 'srd-5.1')).toThrow(/variant/);
    const choice = { ...human, languageProficiencies: [{ common: true, anyExotic: 1 }] };
    expect(() => toSpecies(choice, [], 'srd-5.1')).toThrow(/language/);
    const twice = { ...dwarf, entries: [...dwarf.entries, ...dwarf.entries] };
    expect(() => toSpecies(twice, [], 'srd-5.1')).toThrow(/repeated/);
  });

  it('um traço sem nome é erro (o texto não teria onde morar)', () => {
    const broken = { ...dwarf, entries: ['Loose paragraph.'] };
    expect(() => toSpecies(broken, [], 'srd-5.1')).toThrow(/Dwarf/);
  });
});
