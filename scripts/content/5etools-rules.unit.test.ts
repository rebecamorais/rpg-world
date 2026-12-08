import { describe, expect, it } from 'vitest';

import {
  type FiveToolsAction,
  type FiveToolsRule,
  type FiveToolsSense,
  type FiveToolsStatus,
  isSrdRule,
  isSrdSense,
  toAction,
  toRule,
  toSense,
  toStatus,
  unusedSrdFixes,
} from './5etools-rules';

const rule = (fields: Partial<FiveToolsRule>): FiveToolsRule => ({
  name: 'Bloodied',
  source: 'XPHB',
  page: 362,
  srd52: true,
  basicRules2024: true,
  ruleType: 'C',
  entries: [
    'A creature is Bloodied while it has half its {@variantrule Hit Points|XPHB} or fewer.',
  ],
  ...fields,
});

const action = (fields: Partial<FiveToolsAction>): FiveToolsAction => ({
  name: 'Dash',
  source: 'XPHB',
  srd52: true,
  time: [{ number: 1, unit: 'action' }],
  entries: ['When you take the Dash action, you gain extra movement.'],
  ...fields,
});

const status = (fields: Partial<FiveToolsStatus>): FiveToolsStatus => ({
  name: 'Surprised',
  source: 'XPHB',
  srd52: true,
  entries: ['If a creature is caught unawares, it is surprised.'],
  ...fields,
});

describe('toRule', () => {
  it('id pelo nome, texto com as tags do 5etools', () => {
    expect(toRule(rule({}), 'srd-5.2')).toEqual({
      data: { id: 'bloodied' },
      text: {
        name: 'Bloodied',
        description:
          'A creature is Bloodied while it has half its {@variantrule Hit Points|XPHB} or fewer.',
      },
    });
  });

  it('a etiqueta entre colchetes entra no id, como a tag a escreve', () => {
    // {@variantrule Cone [Area of Effect]|XPHB|Cone}
    expect(toRule(rule({ name: 'Cone [Area of Effect]' }), 'srd-5.2').data.id).toBe(
      'cone-area-of-effect',
    );
  });

  it('o dado que pede um número vira o texto que o SRD mostra', () => {
    const { text } = toRule(
      rule({
        entries: [
          {
            type: 'table',
            colLabels: ['Creature Size', 'Carry'],
            rows: [
              ['Tiny', '{@dice #$prompt_number:title=Enter Strength Score$# × 7.5|Str. × 7.5} lb.'],
            ],
          },
        ],
      }),
      'srd-5.2',
    );
    expect(text.description).toBe('Creature Size | Carry\nTiny | Str. × 7.5 lb.');
  });

  it('5.2: troca pelo texto do SRD o que cita os livros pagos', () => {
    const statBlock = rule({
      name: 'Stat Block',
      entries: [
        'Size. A monster is Tiny, Small, Med ium, Large, Huge, or Gargantuan.',
        'Ability Scores. Modifiers, all of which are detailed in {@book chapter 1|XPHB|1}.',
        'AC. Hit Points, which are detailed in {@book chapter 1|XPHB|1}.',
        'CR. Challenge Rating summarizes the threat a monster poses and is detailed in the {@book Monster Manual|XMM}.',
      ],
    });
    expect(toRule(statBlock, 'srd-5.2').text.description).toBe(
      [
        'Size. A monster is Tiny, Small, Medium, Large, Huge, or Gargantuan.',
        'Ability Scores. Modifiers, all of which are detailed in "Playing the Game."',
        'AC. Hit Points, which are detailed in "Playing the Game."',
        'CR. Challenge Rating summarizes the threat a monster poses and is detailed in "Monsters."',
      ].join('\n'),
    );
  });

  it('"DM" vira "GM" depois das correções do verbete, como nos PDFs dos dois SRD', () => {
    const challenge = rule({
      name: 'Challenge Rating',
      entries: [
        "The {@book Dungeon Master's Guide|XDMG} provides guidance to the DM. The DM's call.",
      ],
    });
    expect(toRule(challenge, 'srd-5.2').text.description).toBe(
      '"Gameplay Toolbox" ("Combat Encounters") provides guidance to the GM. The GM\'s call.',
    );
    const search = action({ name: 'Search', source: 'PHB', srd: true, entries: ['The DM might'] });
    expect(toAction(search, 'srd-5.1').text.description).toBe('The GM might');
  });

  it('o link externo do 5etools vira só o texto', () => {
    const { text } = toRule(
      rule({
        name: 'Player Character',
        entries: [
          'A player character is a character controlled by a {@link player|https://coveryourtracks.eff.org}.',
        ],
      }),
      'srd-5.2',
    );
    expect(text.description).toBe('A player character is a character controlled by a player.');
  });

  it('para em campo que não conhece', () => {
    expect(() => toRule(rule({ foo: 1 } as Partial<FiveToolsRule>), 'srd-5.2')).toThrow(
      /fields the importer doesn't know: foo/,
    );
  });
});

describe('toAction', () => {
  it('tempo: ação, ação bônus, reação, livre ou varia', () => {
    expect(toAction(action({}), 'srd-5.2').data).toEqual({ id: 'dash', time: 'action' });
    const time = (t: FiveToolsAction['time']) => toAction(action({ time: t }), 'srd-5.2').data.time;
    expect(time([{ number: 1, unit: 'bonus' }])).toBe('bonus');
    expect(time([{ number: 1, unit: 'reaction' }])).toBe('reaction');
    expect(time(['Free'])).toBe('free');
    expect(time(['Varies'])).toBe('varies');
    expect(() => time([{ number: 1, unit: 'minute' }])).toThrow(/time/);
  });

  it('veja também: só as ações do mesmo livro', () => {
    expect(
      toAction(
        action({
          name: 'Attack',
          source: 'PHB',
          srd: true,
          srd52: undefined,
          seeAlsoAction: ['disarm|dmg', 'grapple', 'shove aside|dmg', 'two-weapon fighting'],
        }),
        'srd-5.1',
      ).data.seeAlso,
    ).toEqual(['grapple', 'two-weapon-fighting']);
    expect(
      toAction(action({ seeAlsoAction: ['two-weapon fighting|xphb'] }), 'srd-5.2').data.seeAlso,
    ).toEqual(['two-weapon-fighting']);
  });

  it('veja também: para em livro que não conhece', () => {
    expect(() => toAction(action({ seeAlsoAction: ['hide|xge'] }), 'srd-5.2')).toThrow(
      /Dash: see also from a book the importer doesn't know: hide\|xge/,
    );
  });

  it('5.1: troca pelo texto do SRD o que vem do PHB e da errata', () => {
    const ready = action({
      name: 'Ready',
      source: 'PHB',
      srd: true,
      srd52: undefined,
      time: [{ number: 1, unit: 'action' }],
      entries: [
        "To be readied, a spell must have a casting time of 1 action, and holding onto the spell's magic requires {@status concentration} (explained in {@book chapter 10|phb|10|concentration}).",
        'You have until the start of your next turn to use a readied action.',
      ],
    });
    expect(toAction(ready, 'srd-5.1').text.description).toBe(
      "To be readied, a spell must have a casting time of 1 action, and holding onto the spell's magic requires {@status concentration}.",
    );
    // If 5etools changes the text, the fix no longer knows what it replaces: stop instead of guessing
    expect(() => toAction({ ...ready, entries: [ready.entries[0] as string] }, 'srd-5.1')).toThrow(
      /Ready: the text to replace with the SRD's is no longer in the 5etools text/,
    );
  });

  it('5.2: tira a nota editorial do 5etools ({@note})', () => {
    const help = action({
      name: 'Help',
      entries: [
        'When you take the Help action, you do one of the following.',
        '{@note Additionally, the Help action may be used to {@book stabilize a creature|XPHB|1|Stabilizing a Character}.}',
      ],
    });
    expect(toAction(help, 'srd-5.2').text.description).toBe(
      'When you take the Help action, you do one of the following.',
    );
  });

  it('para em campo que não conhece', () => {
    expect(() => toAction(action({ foo: 1 } as Partial<FiveToolsAction>), 'srd-5.2')).toThrow(
      /fields the importer doesn't know: foo/,
    );
  });
});

describe('toStatus', () => {
  it('id pelo nome e texto', () => {
    expect(toStatus(status({}), 'srd-5.2')).toEqual({
      data: { id: 'surprised' },
      text: {
        name: 'Surprised',
        description: 'If a creature is caught unawares, it is surprised.',
      },
    });
  });
});

describe('isSrdRule', () => {
  it('filtra pelo livro e pela marca do SRD', () => {
    expect(isSrdRule(rule({}), 'srd-5.2')).toBe(true);
    expect(isSrdRule(rule({}), 'srd-5.1')).toBe(false);
    const phb = action({ source: 'PHB', srd: true, srd52: undefined });
    expect(isSrdRule(phb, 'srd-5.1')).toBe(true);
    expect(isSrdRule(phb, 'srd-5.2')).toBe(false);
    // The DMG's own text (Activate an Item, Madness) is not the SRD's, even when 5etools marks it
    expect(isSrdRule(action({ source: 'DMG', srd: true, srd52: undefined }), 'srd-5.1')).toBe(
      false,
    );
    expect(isSrdRule(rule({ srd52: undefined }), 'srd-5.2')).toBe(false);
  });
});

// Real 5etools objects (v2.38.0, data/senses.json)
const sense = (fields: Partial<FiveToolsSense>): FiveToolsSense => ({
  name: 'Darkvision',
  source: 'PHB',
  page: 183,
  srd: true,
  basicRules: true,
  reprintedAs: ['Darkvision|XPHB'],
  entries: [
    "Many creatures in fantasy gaming worlds, especially those that dwell underground, have darkvision. Within a specified range, a creature with darkvision can see in dim light as if it were bright light and in darkness as if it were dim light, so areas of darkness are only lightly obscured as far as that creature is concerned. However, the creature can't discern color in that darkness, only shades of gray.",
  ],
  ...fields,
});

describe('toSense', () => {
  it('5.1: a Visão no Escuro com o texto da p. 86, de antes da errata do PHB', () => {
    expect(toSense(sense({}), 'srd-5.1')).toEqual({
      data: { id: 'darkvision' },
      text: {
        name: 'Darkvision',
        description:
          "Many creatures in fantasy gaming worlds, especially those that dwell underground, have darkvision. Within a specified range, a creature with darkvision can see in darkness as if the darkness were dim light, so areas of darkness are only lightly obscured as far as that creature is concerned. However, the creature can't discern color in darkness, only shades of gray.",
      },
    });
  });

  it('5.1: o Sentido Sísmico do Monster Manual com "monster", como a p. 257', () => {
    const tremorsense = sense({
      name: 'Tremorsense',
      source: 'MM',
      page: 9,
      entries: [
        'A creature with tremorsense can detect and pinpoint the origin of vibrations within a specific radius, provided that the creature and the source of the vibrations are in contact with the same ground or substance.',
      ],
    });
    expect(toSense(tremorsense, 'srd-5.1').text.description).toBe(
      'A monster with tremorsense can detect and pinpoint the origin of vibrations within a specific radius, provided that the monster and the source of the vibrations are in contact with the same ground or substance.',
    );
    // 5etools changed the text: the import stops instead of serving the book's wording
    expect(() => toSense(sense({ name: 'Tremorsense', entries: ['Other.'] }), 'srd-5.1')).toThrow(
      /Tremorsense/,
    );
  });

  it('5.2: a lista da Visão Verdadeira vira linhas com o título', () => {
    const truesight = sense({
      name: 'Truesight',
      source: 'XPHB',
      srd: undefined,
      srd52: true,
      entries: [
        'If you have Truesight, your vision is enhanced within a specified range. Within that range, your vision pierces through the following:',
        {
          type: 'list',
          style: 'list-hang-notitle',
          items: [
            {
              type: 'item',
              name: 'Darkness',
              entries: ['You can see in normal and magical {@variantrule Darkness|XPHB}.'],
            },
            { type: 'item', name: 'Ethereal Plane', entries: ['You see into the Ethereal Plane.'] },
          ],
        },
      ],
    });
    expect(toSense(truesight, 'srd-5.2').text.description).toBe(
      [
        'If you have Truesight, your vision is enhanced within a specified range. Within that range, your vision pierces through the following:',
        '• Darkness. You can see in normal and magical {@variantrule Darkness|XPHB}.',
        '• Ethereal Plane. You see into the Ethereal Plane.',
      ].join('\n'),
    );
  });

  it('só PHB e MM (5.1) ou XPHB (5.2), com a marca do SRD', () => {
    expect(isSrdSense(sense({}), 'srd-5.1')).toBe(true);
    expect(isSrdSense(sense({ source: 'MM' }), 'srd-5.1')).toBe(true);
    expect(isSrdSense(sense({ source: 'DMG' }), 'srd-5.1')).toBe(false);
    expect(isSrdSense(sense({ srd: undefined }), 'srd-5.1')).toBe(false);
    expect(isSrdSense(sense({}), 'srd-5.2')).toBe(false);
    expect(isSrdSense(sense({ source: 'XPHB', srd52: true }), 'srd-5.2')).toBe(true);
  });

  it('para em campo que não conhece', () => {
    expect(() => toSense(sense({ foo: 1 } as Partial<FiveToolsSense>), 'srd-5.1')).toThrow(
      /fields the importer doesn't know: foo/,
    );
  });
});

describe('unusedSrdFixes', () => {
  it('aponta a correção de um verbete que o 5etools não tem mais', () => {
    const seen = [{ kind: 'rule' as const, name: 'Stat Block' }];
    expect(unusedSrdFixes('srd-5.2', seen)).not.toContain('rule:Stat Block');
    expect(unusedSrdFixes('srd-5.2', seen)).toContain('rule:Unarmed Strike');
    // Same name, other kind: the 5.2 glossary has no Hide, the action does
    expect(unusedSrdFixes('srd-5.2', [{ kind: 'rule', name: 'Hide' }])).toContain('action:Hide');
  });
});
