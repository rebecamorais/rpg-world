import { describe, expect, it } from 'vitest';

import {
  type FiveToolsAction,
  type FiveToolsRule,
  type FiveToolsStatus,
  isSrdRule,
  toAction,
  toRule,
  toStatus,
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
    expect(toRule(rule({}))).toEqual({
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
    expect(toRule(rule({ name: 'Cone [Area of Effect]' })).data.id).toBe('cone-area-of-effect');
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
    );
    expect(text.description).toBe('Creature Size | Carry\nTiny | Str. × 7.5 lb.');
  });

  it('para em campo que não conhece', () => {
    expect(() => toRule(rule({ foo: 1 } as Partial<FiveToolsRule>))).toThrow(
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

  it('5.1: tira a frase da errata do PHB que o SRD não tem', () => {
    const grapple = action({
      name: 'Grapple',
      source: 'PHB',
      srd: true,
      srd52: undefined,
      entries: [
        'Using at least one free hand, you try to seize the target. You succeed automatically if the target is {@condition incapacitated}. If you succeed, you subject the target to the {@condition grappled} condition.',
      ],
    });
    expect(toAction(grapple, 'srd-5.1').text.description).toBe(
      'Using at least one free hand, you try to seize the target. If you succeed, you subject the target to the {@condition grappled} condition.',
    );
    // If 5etools drops the sentence, the fix has nothing to remove: stop instead of guessing
    expect(() =>
      toAction({ ...grapple, entries: ['Using at least one free hand.'] }, 'srd-5.1'),
    ).toThrow(/Grapple/);
  });

  it('para em campo que não conhece', () => {
    expect(() => toAction(action({ foo: 1 } as Partial<FiveToolsAction>), 'srd-5.2')).toThrow(
      /fields the importer doesn't know: foo/,
    );
  });
});

describe('toStatus', () => {
  it('id pelo nome e texto', () => {
    expect(toStatus(status({}))).toEqual({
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
