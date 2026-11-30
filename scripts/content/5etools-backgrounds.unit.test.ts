import { describe, expect, it } from 'vitest';

import { type FiveToolsBackground, isSrdBackground, toBackground } from './5etools-backgrounds';

const sage: FiveToolsBackground = {
  name: 'Sage',
  source: 'XPHB',
  srd52: true,
  ability: [
    { choose: { weighted: { from: ['con', 'int', 'wis'], weights: [2, 1] } } },
    { choose: { weighted: { from: ['con', 'int', 'wis'], weights: [1, 1, 1] } } },
  ],
  feats: [{ 'magic initiate; wizard|xphb': true }],
  skillProficiencies: [{ arcana: true, history: true }],
  toolProficiencies: [{ "calligrapher's supplies": true }],
  entries: [
    {
      type: 'list',
      style: 'list-hang-notitle',
      items: [
        { type: 'item', name: 'Ability Scores:', entry: 'Constitution, Intelligence, Wisdom' },
        { type: 'item', name: 'Feat:', entry: '{@feat Magic Initiate|XPHB} (Wizard)' },
      ],
    },
  ],
};

describe('toBackground', () => {
  it('atributos, talento de origem com lista de magia, perícias e ferramenta (2024)', () => {
    expect(toBackground(sage).data).toEqual({
      id: 'sage',
      abilityScores: ['CON', 'INT', 'WIS'],
      feat: { id: 'magic-initiate', spellList: 'wizard' },
      skills: ['ARCANA', 'HISTORY'],
      tools: ['calligrapher-s-supplies'],
    });
  });

  // The "Skill Proficiencies:" lines were coming out empty, and titles with a colon got a period
  it('o texto traz as linhas da lista com o título como o livro escreve', () => {
    expect(toBackground(sage).text).toEqual({
      name: 'Sage',
      description:
        '• Ability Scores: Constitution, Intelligence, Wisdom\n• Feat: {@feat Magic Initiate|XPHB} (Wizard)',
    });
  });

  it('ferramenta à escolha (Soldado) e idiomas à escolha (Acólito de 2014)', () => {
    expect(
      toBackground({
        ...sage,
        name: 'Soldier',
        feats: [{ 'savage attacker|xphb': true }],
        skillProficiencies: [{ athletics: true, 'sleight of hand': true }],
        toolProficiencies: [{ anyGamingSet: 1 }],
      }).data,
    ).toMatchObject({
      feat: { id: 'savage-attacker' },
      skills: ['ATHLETICS', 'SLEIGHT_OF_HAND'],
      tools: [],
      toolChoice: { count: 1, from: ['gaming-set'] },
    });
    expect(
      toBackground({
        name: 'Acolyte',
        source: 'PHB',
        srd: true,
        skillProficiencies: [{ insight: true, religion: true }],
        languageProficiencies: [{ anyStandard: 2 }],
        entries: ['As an acolyte…'],
      }).data,
    ).toEqual({
      id: 'acolyte',
      skills: ['INSIGHT', 'RELIGION'],
      tools: [],
      languages: { anyStandard: 2 },
    });
  });

  it('para em campo, ferramenta ou alternativa que não conhece', () => {
    expect(() =>
      toBackground({ ...sage, skillToolLanguageProficiencies: [] } as FiveToolsBackground),
    ).toThrow(/skillToolLanguageProficiencies/);
    expect(() => toBackground({ ...sage, toolProficiencies: [{ anyArtisansTool: 1 }] })).toThrow(
      /anyArtisansTool/,
    );
    expect(() =>
      toBackground({ ...sage, skillProficiencies: [{ arcana: true }, { history: true }] }),
    ).toThrow(/alternatives/);
  });

  it('para em talento de outro livro e em atributos fora do +2/+1 e +1/+1/+1', () => {
    expect(() => toBackground({ ...sage, feats: [{ 'savage attacker|phb': true }] })).toThrow(
      /feat/,
    );
    expect(() =>
      toBackground({ ...sage, feats: [{ 'magic initiate; wizard|xphb': false }] }),
    ).toThrow(/feat/);
    expect(() =>
      toBackground({
        ...sage,
        ability: [{ choose: { weighted: { from: ['con', 'int', 'wis'], weights: [1, 1] } } }],
      }),
    ).toThrow(/ability scores/);
  });
});

describe('isSrdBackground', () => {
  it('cada fonte só pega o seu livro e a sua marca do SRD', () => {
    expect(isSrdBackground(sage, 'srd-5.2')).toBe(true);
    expect(isSrdBackground(sage, 'srd-5.1')).toBe(false);
  });
});
