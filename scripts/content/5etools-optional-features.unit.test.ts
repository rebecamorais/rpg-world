import { describe, expect, it } from 'vitest';

import {
  type FiveToolsOptionalFeature,
  isSrdOptionalFeature,
  toOptionalFeature,
} from './5etools-optional-features';

const feature = (fields: Partial<FiveToolsOptionalFeature>): FiveToolsOptionalFeature => ({
  name: 'Test Feature',
  source: 'XPHB',
  srd52: true,
  featureType: ['EI'],
  entries: ['You gain the following benefit.'],
  ...fields,
});

const WARLOCK_2024 = { name: 'Warlock', source: 'XPHB', visibleStats: true };

describe('toOptionalFeature', () => {
  it('categorias, id pelo nome e texto', () => {
    const { data, text } = toOptionalFeature(
      feature({
        name: 'Agonizing Blast',
        source: 'PHB',
        srd: true,
        srd52: undefined,
        prerequisite: [{ spell: ['eldritch blast#c'] }],
      }),
    );
    expect(data).toEqual({
      id: 'agonizing-blast',
      categories: ['EI'],
      prerequisite: { spell: 'eldritch-blast' },
    });
    expect(text).toEqual({
      name: 'Agonizing Blast',
      description: 'You gain the following benefit.',
    });
  });

  it('estilos de luta guardam todas as classes que os oferecem', () => {
    expect(
      toOptionalFeature(feature({ featureType: ['FS:F', 'FS:P', 'FS:R'] })).data.categories,
    ).toEqual(['FS:F', 'FS:P', 'FS:R']);
  });

  it('pacto e nível de Bruxo (2014)', () => {
    expect(
      toOptionalFeature(
        feature({
          prerequisite: [{ pact: 'Blade', level: { level: 12, class: { name: 'Warlock' } } }],
        }),
      ).data.prerequisite,
    ).toEqual({ level: 12, pact: 'blade' });
  });

  it('invocação exigida e truque de Bruxo (2024)', () => {
    expect(
      toOptionalFeature(
        feature({
          prerequisite: [
            {
              level: { level: 5, class: WARLOCK_2024 },
              optionalfeature: ['pact of the blade|xphb'],
            },
          ],
        }),
      ).data.prerequisite,
    ).toEqual({ level: 5, invocation: 'pact-of-the-blade' });
    expect(
      toOptionalFeature(
        feature({
          prerequisite: [
            {
              spell: [
                { choose: 'level=0|class=Warlock', entry: 'a Warlock Cantrip That Deals Damage' },
              ],
            },
          ],
        }),
      ).data.prerequisite,
    ).toEqual({ cantrip: 'damage' });
    expect(
      toOptionalFeature(
        feature({
          prerequisite: [
            {
              spell: [
                {
                  choose: 'level=0|class=Warlock|spell attack=m;r;o',
                  entry: 'a Warlock Cantrip That Deals Damage via an Attack Roll',
                },
              ],
            },
          ],
        }),
      ).data.prerequisite,
    ).toEqual({ cantrip: 'attack-roll' });
  });

  it('magias fixas, diárias e rituais; escolhidas ficam no texto', () => {
    const spells = (additionalSpells: FiveToolsOptionalFeature['additionalSpells']) =>
      toOptionalFeature(feature({ additionalSpells })).data.spells;
    expect(spells([{ innate: { _: ['mage armor|xphb'] } }])).toEqual([{ id: 'mage-armor' }]);
    expect(spells([{ innate: { _: { daily: { '1e': ['slow'] } } } }])).toEqual([
      { id: 'slow', daily: 1 },
    ]);
    expect(spells([{ ability: 'cha', innate: { _: { ritual: ['find familiar'] } } }])).toEqual([
      { id: 'find-familiar', ritual: true },
    ]);
    expect(
      spells([
        {
          ability: 'cha',
          known: { _: [{ choose: 'level=0', count: 3 }] },
          prepared: { _: [{ choose: 'level=1|components & miscellaneous=ritual', count: 2 }] },
        },
      ]),
    ).toBeUndefined();
    expect(
      spells([
        {
          ability: 'cha',
          innate: {
            _: { ritual: [{ choose: 'Components & Miscellaneous=ritual|level=1', count: 2 }] },
          },
        },
      ]),
    ).toBeUndefined();
  });

  it('custo da Metamagia', () => {
    const cost = (consumes: FiveToolsOptionalFeature['consumes']) =>
      toOptionalFeature(feature({ featureType: ['MM'], consumes })).data.cost;
    expect(cost({ name: 'Sorcery Point' })).toEqual({ sorceryPoints: 1 });
    expect(cost({ name: 'Sorcery Point', amount: 3 })).toEqual({ sorceryPoints: 3 });
    expect(cost({ name: 'Sorcery Point', amountMin: 1, amountMax: 9 })).toEqual({
      sorceryPoints: 'spell-level',
    });
  });

  it('perícias fixas e talento de origem', () => {
    expect(
      toOptionalFeature(feature({ skillProficiencies: [{ deception: true, persuasion: true }] }))
        .data.skills,
    ).toEqual(['DECEPTION', 'PERSUASION']);
    expect(
      toOptionalFeature(
        feature({
          featProgression: [{ name: 'Origin Feat', category: ['O'], progression: { '*': 1 } }],
        }),
      ).data.featChoice,
    ).toBe('origin');
  });

  // Nothing is lost without anyone noticing
  it('para em campo, pré-requisito, magia ou custo que não conhece', () => {
    expect(() =>
      toOptionalFeature({ ...feature({}), foo: 1 } as unknown as FiveToolsOptionalFeature),
    ).toThrow(/fields the importer doesn't know: foo/);
    expect(() =>
      toOptionalFeature(
        feature({
          prerequisite: [
            { race: [{ name: 'elf' }] },
          ] as unknown as FiveToolsOptionalFeature['prerequisite'],
        }),
      ),
    ).toThrow(/prerequisite/);
    expect(() =>
      toOptionalFeature(
        feature({
          prerequisite: [
            { level: 5 },
            { level: 7 },
          ] as unknown as FiveToolsOptionalFeature['prerequisite'],
        }),
      ),
    ).toThrow(/prerequisite/);
    expect(() =>
      toOptionalFeature(
        feature({
          additionalSpells: [
            { expanded: { s1: ['bless'] } },
          ] as unknown as FiveToolsOptionalFeature['additionalSpells'],
        }),
      ),
    ).toThrow(/spells/);
    expect(() => toOptionalFeature(feature({ consumes: { name: 'Ki Point' } }))).toThrow(/cost/);
    expect(() =>
      toOptionalFeature(
        feature({
          skillProficiencies: [
            { any: 2 },
          ] as unknown as FiveToolsOptionalFeature['skillProficiencies'],
        }),
      ),
    ).toThrow(/skill/);
  });
});

describe('isSrdOptionalFeature', () => {
  it('cada fonte só pega o seu livro e a sua marca do SRD', () => {
    expect(isSrdOptionalFeature(feature({}), 'srd-5.2')).toBe(true);
    expect(isSrdOptionalFeature(feature({}), 'srd-5.1')).toBe(false);
    expect(isSrdOptionalFeature(feature({ srd52: undefined }), 'srd-5.2')).toBe(false);
    expect(
      isSrdOptionalFeature(feature({ source: 'PHB', srd: true, srd52: undefined }), 'srd-5.1'),
    ).toBe(true);
  });
});
