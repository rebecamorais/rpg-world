import { describe, expect, it } from 'vitest';

import {
  type FiveToolsOptionalFeature,
  isSrdOptionalFeature,
  toOptionalFeature,
  unusedSrdFixes,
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

  // Pact of the Chain as 5etools v2.38.0 has it (data/optionalfeatures.json), trimmed
  const chain = {
    name: 'Pact of the Chain',
    entries: [
      "You choose one of the following special forms: {@creature Imp|XMM}, {@creature Slaad Tadpole|XMM}, or {@creature Venomous Snake|XMM} (see appendix B for the familiar's stat block).",
    ],
  };

  it('texto: o do PDF onde o 5etools difere, e GM no lugar de DM', () => {
    const withSpell = {
      ...chain,
      additionalSpells: [{ ability: 'cha', innate: { _: { ritual: ['find familiar|xphb'] } } }],
    };
    expect(toOptionalFeature(feature(withSpell)).text.description).toBe(
      "You choose one of the following special forms: {@creature Imp|XMM}, or {@creature Venomous Snake|XMM} (see “Monsters” for the familiar's stat block).",
    );
    const twinned = feature({
      name: 'Twinned Spell',
      source: 'PHB',
      srd: true,
      srd52: undefined,
      entries: [
        "For example, {@spell magic missile} and {@spell scorching ray} aren't eligible, but {@spell ray of frost} and {@spell chromatic orb} are. The DM decides.",
      ],
    });
    expect(toOptionalFeature(twinned).text.description).toBe(
      "For example, {@spell magic missile} and {@spell scorching ray} aren't eligible, but {@spell ray of frost} is. The GM decides.",
    );
    expect(() => toOptionalFeature({ ...twinned, entries: ['Other.'] })).toThrow(
      /no longer in the 5etools text/,
    );
    expect(
      unusedSrdFixes(['Twinned Spell|PHB', 'Pact of the Blade|PHB', 'Pact of the Chain|PHB']),
    ).toEqual(['Pact of the Chain|XPHB']);
  });

  it('texto do SRD 5.1: sem o capítulo 5, e o ataque do familiar como o PDF diz', () => {
    const blade = feature({
      name: 'Pact of the Blade',
      source: 'PHB',
      srd: true,
      srd52: undefined,
      entries: [
        'You can choose the form that this melee weapon takes each time you create it (see chapter 5 for weapon options). You are proficient with it.',
      ],
    });
    expect(toOptionalFeature(blade).text.description).toBe(
      'You can choose the form that this melee weapon takes each time you create it. You are proficient with it.',
    );
    const chain51 = feature({
      name: 'Pact of the Chain',
      source: 'PHB',
      srd: true,
      srd52: undefined,
      entries: [
        'You can forgo one of your own attacks to allow your familiar to use its reaction to make one attack of its own.',
      ],
    });
    expect(toOptionalFeature(chain51).text.description).toBe(
      'You can forgo one of your own attacks to allow your familiar to make one attack of its own with its reaction.',
    );
  });

  it('corrige o que o 5etools codifica diferente do SRD, e para se o 5etools mudar', () => {
    expect(
      toOptionalFeature(
        feature({
          name: 'Chains of Carceri',
          source: 'PHB',
          srd: true,
          srd52: undefined,
          additionalSpells: [{ innate: { _: { daily: { '1e': ['hold monster'] } } } }],
        }),
      ).data.spells,
    ).toEqual([{ id: 'hold-monster' }]);
    expect(
      toOptionalFeature(
        feature({
          ...chain,
          additionalSpells: [{ ability: 'cha', innate: { _: { ritual: ['find familiar|xphb'] } } }],
        }),
      ).data.spells,
    ).toEqual([{ id: 'find-familiar' }]);
    expect(() =>
      toOptionalFeature(
        feature({
          ...chain,
          additionalSpells: [{ innate: { _: ['find familiar|xphb'] } }],
        }),
      ),
    ).toThrow(/no longer matches/);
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
    const badSpells = (additionalSpells: unknown) => () =>
      toOptionalFeature(
        feature({
          additionalSpells: additionalSpells as FiveToolsOptionalFeature['additionalSpells'],
        }),
      );
    expect(badSpells([{ innate: { _: ['jump'], 5: ['fly'] } }])).toThrow(/innate\.5/);
    expect(badSpells([{ innate: { _: [{ name: 'fly' }] } }])).toThrow(/isn't a choice/);
    expect(badSpells([{ known: { _: ['light'] } }])).toThrow(/fixed known/);
    expect(badSpells([{ ability: 'int', innate: { _: ['jump'] } }])).toThrow(/ability/);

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
