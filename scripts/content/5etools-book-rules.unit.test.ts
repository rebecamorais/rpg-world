import { describe, expect, it } from 'vitest';

import {
  type FiveToolsBook,
  SRD_SECTIONS,
  type SrdSection,
  UNTITLED_TABLE,
  toSectionRule,
  unusedSectionFixes,
} from './5etools-book-rules';

const book = (data: FiveToolsBook['data']): FiveToolsBook => ({ data });

const COMBAT = book([
  {
    type: 'section',
    name: 'Combat',
    entries: [
      { type: 'inset', name: 'Combat Step by Step', entries: ['Not in the SRD.'] },
      {
        type: 'section',
        name: 'Cover',
        entries: [
          'Walls, trees, creatures, and other obstacles can provide cover during combat.',
          {
            type: 'table',
            colLabels: ['Cover', 'AC bonus'],
            rows: [
              ['Half', 2],
              ['Three-quarters', 5],
            ],
          },
        ],
      },
      {
        type: 'section',
        name: 'Making an Attack',
        entries: [
          'Whether you are striking with a melee weapon, follow this structure.',
          {
            type: 'entries',
            name: 'Melee Attacks',
            entries: [
              'Used in hand-to-hand combat.',
              { type: 'entries', name: 'Opportunity Attacks', entries: ['In the actions file.'] },
            ],
          },
        ],
      },
    ],
  },
]);

const section = (fields: Partial<SrdSection>): SrdSection => ({
  name: 'Cover',
  book: 'PHB',
  path: ['Combat', 'Cover'],
  ...fields,
});

describe('toSectionRule', () => {
  it('id pelo título do SRD; tabela com números vira texto', () => {
    expect(toSectionRule(section({}), COMBAT, 'srd-5.1')).toEqual({
      data: { id: 'cover' },
      text: {
        name: 'Cover',
        description:
          'Walls, trees, creatures, and other obstacles can provide cover during combat.\nCover | AC bonus\nHalf | 2\nThree-quarters | 5',
      },
    });
  });

  it('acha a seção em qualquer profundidade do capítulo e deixa de fora as partes omitidas', () => {
    const rule = toSectionRule(
      section({
        // A name with no SRD fixes, so only the omission shows
        name: 'Attacking',
        path: ['Combat', 'Making an Attack'],
        omit: ['Opportunity Attacks'],
      }),
      COMBAT,
      'srd-5.1',
    );
    expect(rule.text.description).toBe(
      'Whether you are striking with a melee weapon, follow this structure.\nMelee Attacks. Used in hand-to-hand combat.',
    );
  });

  it('deixa de fora uma tabela pela legenda, ou a tabela sem legenda', () => {
    const tools = book([
      {
        type: 'section',
        name: 'Tools',
        entries: [
          'A tool helps you to do something.',
          { type: 'table', caption: 'Tools', rows: [['Dice set', '1 sp']] },
          { type: 'table', rows: [['Lute', '35 gp']] },
        ],
      },
    ]);
    expect(
      toSectionRule(
        section({ name: 'Tools', path: ['Tools'], omit: ['Tools', UNTITLED_TABLE] }),
        tools,
        'srd-5.1',
      ).text.description,
    ).toBe('A tool helps you to do something.');
  });

  it('para quando a parte omitida não existe mais', () => {
    expect(() => toSectionRule(section({ omit: ['Total Cover'] }), COMBAT, 'srd-5.1')).toThrow(
      /Total Cover/,
    );
  });

  it('para quando a seção não existe ou o caminho acha duas', () => {
    expect(() =>
      toSectionRule(section({ path: ['Combat', 'Grappling'] }), COMBAT, 'srd-5.1'),
    ).toThrow(/Grappling/);
    const twice = book([
      { type: 'section', name: 'A', entries: [{ type: 'entries', name: 'B', entries: ['x'] }] },
      { type: 'section', name: 'A', entries: ['y'] },
    ]);
    expect(() => toSectionRule(section({ name: 'B', path: ['A', 'B'] }), twice, 'srd-5.1')).toThrow(
      /A/,
    );
  });

  it('"DM" vira "GM", como nos PDFs', () => {
    const gm = book([{ type: 'section', name: 'Time', entries: ['The DM determines the time.'] }]);
    expect(
      toSectionRule(section({ name: 'Timekeeping', path: ['Time'] }), gm, 'srd-5.1').text
        .description,
    ).toBe('The GM determines the time.');
  });
});

describe('SRD_SECTIONS', () => {
  it('ids únicos e sem repetir os da mesma fonte', () => {
    for (const sections of Object.values(SRD_SECTIONS)) {
      const names = sections.map((s) => s.name);
      expect(new Set(names).size).toBe(names.length);
    }
  });

  it('Inspiração (2014) no 5.1 e Multiclasse nas duas edições', () => {
    expect(SRD_SECTIONS['srd-5.1'].map((s) => s.name)).toEqual(
      expect.arrayContaining(['Inspiration', 'Multiclassing', 'Cover', 'Resting']),
    );
    expect(SRD_SECTIONS['srd-5.2'].map((s) => s.name)).toEqual(['Multiclassing']);
  });

  it('toda correção do SRD é de uma seção importada', () => {
    for (const [source, sections] of Object.entries(SRD_SECTIONS))
      expect(
        unusedSectionFixes(
          source as keyof typeof SRD_SECTIONS,
          sections.map((s) => s.name),
        ),
      ).toEqual([]);
  });
});
