import { describe, expect, it } from 'vitest';

import { type FiveToolsFeat, isSrdFeat, toFeat } from './5etools-feats';

const ALL = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;

const feat = (fields: Partial<FiveToolsFeat>): FiveToolsFeat => ({
  name: 'Test Feat',
  source: 'XPHB',
  srd52: true,
  entries: ['You gain the following benefits.'],
  ...fields,
});

describe('toFeat', () => {
  it('categoria, id pelo nome e texto', () => {
    const { data, text } = toFeat(feat({ name: 'Savage Attacker', category: 'O' }));
    expect(data).toEqual({ id: 'savage-attacker', category: 'origin' });
    expect(text).toEqual({
      name: 'Savage Attacker',
      description: 'You gain the following benefits.',
    });
  });

  it('pré-requisitos alternativos viram um nível e uma lista de mínimos (Agarrador 2024)', () => {
    const { data } = toFeat(
      feat({
        name: 'Grappler',
        category: 'G',
        prerequisite: [
          { level: 4, ability: [{ str: 13 }] },
          { level: 4, ability: [{ dex: 13 }] },
        ],
        ability: [{ choose: { from: ['str', 'dex'] } }],
      }),
    );
    expect(data.prerequisite).toEqual({ level: 4, abilities: [{ STR: 13 }, { DEX: 13 }] });
    expect(data.abilityIncrease).toEqual({ from: ['STR', 'DEX'], max: 20 });
  });

  it('Estilo de Luta e Conjuração como pré-requisito', () => {
    expect(
      toFeat(feat({ category: 'FS', prerequisite: [{ feature: ['Fighting Style'] }] })).data
        .prerequisite,
    ).toEqual({ feature: 'fighting-style' });
    expect(
      toFeat(feat({ category: 'EB', prerequisite: [{ level: 19, spellcasting2020: true }] })).data
        .prerequisite,
    ).toEqual({ level: 19, spellcasting: true });
  });

  it('Dádiva Épica sobe até 30; Aumento no Valor de Atributo é +2 ou +1/+1', () => {
    expect(
      toFeat(feat({ category: 'EB', ability: [{ choose: { from: ['int', 'wis'] }, max: 30 }] }))
        .data.abilityIncrease,
    ).toEqual({ from: ['INT', 'WIS'], max: 30 });
    expect(
      toFeat(
        feat({
          category: 'G',
          repeatable: true,
          ability: [
            { choose: { from: [...ALL], amount: 2 }, hidden: true },
            { choose: { from: [...ALL], count: 2 }, hidden: true },
          ],
        }),
      ).data,
    ).toMatchObject({
      repeatable: true,
      abilityIncrease: { from: ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'], max: 20, split: true },
    });
  });

  it('listas de magia (Iniciado em Magia) e escolha de proficiências (Habilidoso)', () => {
    expect(
      toFeat(feat({ additionalSpells: [{ name: 'Cleric Spells' }, { name: 'Wizard Spells' }] }))
        .data.spellLists,
    ).toEqual(['cleric', 'wizard']);
    expect(
      toFeat(
        feat({
          skillToolLanguageProficiencies: [
            { choose: [{ from: ['anySkill', 'anyTool'], count: 3 }] },
          ],
        }),
      ).data.proficiencyChoice,
    ).toEqual({ count: 3, from: ['skill', 'tool'] });
  });

  it('o talento de 2014 não tem categoria', () => {
    expect(
      toFeat(
        feat({
          source: 'PHB',
          srd: true,
          srd52: undefined,
          prerequisite: [{ ability: [{ str: 13 }] }],
        }),
      ).data,
    ).toEqual({ id: 'test-feat', prerequisite: { abilities: [{ STR: 13 }] } });
  });

  // Nothing is lost without anyone noticing
  it('para em campo, categoria ou aumento que não conhece', () => {
    expect(() => toFeat({ ...feat({}), optionalfeatureProgression: [] } as FiveToolsFeat)).toThrow(
      /optionalfeatureProgression/,
    );
    expect(() => toFeat(feat({ category: 'D' }))).toThrow(/category "D"/);
    expect(() => toFeat(feat({ ability: [{ choose: { from: ['str'], amount: 2 } }] }))).toThrow(
      /ability increase/,
    );
    expect(() =>
      toFeat(feat({ prerequisite: [{ level: 4 }, { level: 8, ability: [{ dex: 13 }] }] })),
    ).toThrow(/prerequisite alternatives/);
  });

  it('para no que ficaria de fora: campo na 2ª alternativa, alternativa sem atributo, concessão fixa', () => {
    expect(() =>
      toFeat(
        feat({
          prerequisite: [
            { level: 4, ability: [{ str: 13 }] },
            { level: 4, ability: [{ dex: 13 }], proficiency: [{ armor: 'medium' }] },
          ] as unknown as FiveToolsFeat['prerequisite'],
        }),
      ),
    ).toThrow(/proficiency/);
    expect(() =>
      toFeat(feat({ prerequisite: [{ level: 4 }, { level: 4, ability: [{ dex: 13 }] }] })),
    ).toThrow(/prerequisite alternatives/);
    expect(() =>
      toFeat(
        feat({
          skillToolLanguageProficiencies: [
            { athletics: true, choose: [{ from: ['anySkill'], count: 1 }] },
          ] as unknown as FiveToolsFeat['skillToolLanguageProficiencies'],
        }),
      ),
    ).toThrow(/athletics/);
    expect(() =>
      toFeat(
        feat({
          ability: [{ choose: { from: ['str'] }, con: 1 }] as unknown as FiveToolsFeat['ability'],
        }),
      ),
    ).toThrow(/ability increase/);
    expect(() =>
      toFeat(feat({ ability: [{ str: 1 }] as unknown as FiveToolsFeat['ability'] })),
    ).toThrow(/ability increase/);
  });
});

describe('isSrdFeat', () => {
  it('cada fonte só pega o seu livro e a sua marca do SRD', () => {
    expect(isSrdFeat(feat({}), 'srd-5.2')).toBe(true);
    expect(isSrdFeat(feat({}), 'srd-5.1')).toBe(false);
    expect(isSrdFeat(feat({ srd52: undefined }), 'srd-5.2')).toBe(false);
  });
});
