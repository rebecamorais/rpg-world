import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import type { ClassData } from '../content/class.schema';
import type { Edition } from '../content/editions';
import { type CheckRequest, checkBonus } from './check-rules';

/*
 * The rules of section 4 of the rolls design, by edition, with the features read from each
 * source's classes.json (as class-progression.unit.test.ts does). Every ability score is 10
 * (modifier 0), so a total is only what the rules add.
 */

const SOURCE: Record<Edition, string> = { '2014': 'srd-5.1', '2024': 'srd-5.2' };
const classesOf = (edition: Edition) =>
  JSON.parse(
    readFileSync(path.join(process.cwd(), `content/dnd5e/${SOURCE[edition]}/classes.json`), 'utf8'),
  ) as ClassData[];

/** A class's features with its first subclass (bard: Lore, fighter: Champion, rogue: Thief). */
const featuresOf = (edition: Edition, ...ids: string[]) =>
  ids.flatMap((id) => {
    const found = classesOf(edition).find((c) => c.id === id);
    if (!found) throw new Error(`no class ${id}`);
    return [...found.features, ...found.subclasses[0].features];
  });

type Kind = 'skill' | 'ability' | 'tool' | 'save' | 'initiative';

/** A check of each kind, without proficiency (the save too), on a STR-based ability. */
const request = (
  kind: Kind,
  edition: Edition | undefined,
  level: number,
  features: CheckRequest['features'],
  extra: Partial<Record<string, unknown>> = {},
): CheckRequest => {
  const context = { edition, level, features };
  switch (kind) {
    case 'skill':
      return { ...context, kind, skill: 'ATHLETICS', score: 10, proficient: false, ...extra };
    case 'tool':
      return { ...context, kind, ability: 'DEX', score: 10, proficient: false, ...extra };
    case 'ability':
      return { ...context, kind, ability: 'STR', score: 10, ...extra };
    case 'save':
      return { ...context, kind, ability: 'STR', score: 10, proficient: false, ...extra };
    case 'initiative':
      return { ...context, kind, initiative: 2 };
  }
};

const halfOf = (result: ReturnType<typeof checkBonus>) =>
  result.parts.filter((part) => part.source === 'half-proficiency');

const KINDS: Kind[] = ['skill', 'ability', 'tool', 'save', 'initiative'];

/**
 * The table: per class, edition and level, what each kind of check (without proficiency) gets:
 * the half proficiency added (rule and value) and the warning codes.
 */
const TABLE: {
  name: string;
  classes: string[];
  edition: Edition;
  level: number;
  expected: Record<Kind, { half?: [string, number]; warnings?: string[] }>;
}[] = [
  {
    name: 'Bardo 2014 nível 1',
    classes: ['bard'],
    edition: '2014',
    level: 1,
    expected: { skill: {}, ability: {}, tool: {}, save: {}, initiative: {} },
  },
  {
    name: 'Bardo 2014 nível 2',
    classes: ['bard'],
    edition: '2014',
    level: 2,
    expected: {
      skill: { half: ['jack-of-all-trades', 1] },
      ability: { half: ['jack-of-all-trades', 1] },
      tool: { half: ['jack-of-all-trades', 1] },
      save: {},
      initiative: { warnings: ['jack-of-all-trades-initiative'] },
    },
  },
  {
    name: 'Bardo 2024 nível 1',
    classes: ['bard'],
    edition: '2024',
    level: 1,
    expected: { skill: {}, ability: {}, tool: {}, save: {}, initiative: {} },
  },
  {
    name: 'Bardo 2024 nível 2',
    classes: ['bard'],
    edition: '2024',
    level: 2,
    expected: {
      skill: { half: ['jack-of-all-trades', 1] },
      ability: {},
      tool: {},
      save: {},
      initiative: {},
    },
  },
  {
    name: 'Campeão 2014 nível 6',
    classes: ['fighter'],
    edition: '2014',
    level: 6,
    expected: { skill: {}, ability: {}, tool: {}, save: {}, initiative: {} },
  },
  {
    name: 'Campeão 2014 nível 7',
    classes: ['fighter'],
    edition: '2014',
    level: 7,
    expected: {
      skill: { half: ['remarkable-athlete', 2] },
      ability: { half: ['remarkable-athlete', 2] },
      tool: { half: ['remarkable-athlete', 2] },
      save: {},
      initiative: { warnings: ['remarkable-athlete-initiative'] },
    },
  },
  {
    name: 'Campeão 2024 nível 2',
    classes: ['fighter'],
    edition: '2024',
    level: 2,
    expected: { skill: {}, ability: {}, tool: {}, save: {}, initiative: {} },
  },
  {
    name: 'Campeão 2024 nível 3',
    classes: ['fighter'],
    edition: '2024',
    level: 3,
    expected: {
      skill: { warnings: ['remarkable-athlete-advantage'] },
      ability: {},
      tool: {},
      save: {},
      initiative: { warnings: ['remarkable-athlete-advantage'] },
    },
  },
  ...(['2014', '2024'] as const).flatMap((edition) =>
    [edition === '2014' ? 11 : 7, 20].map((level) => ({
      name: `Ladino ${edition} nível ${level}`,
      classes: ['rogue'],
      edition,
      level,
      expected: { skill: {}, ability: {}, tool: {}, save: {}, initiative: {} },
    })),
  ),
  ...(['2014', '2024'] as const).map((edition) => ({
    name: `Mago ${edition} nível 20 (sem regra)`,
    classes: ['wizard'],
    edition,
    level: 20,
    expected: { skill: {}, ability: {}, tool: {}, save: {}, initiative: {} },
  })),
];

describe('checkBonus: meia proficiência e avisos, por classe, edição e nível', () => {
  for (const row of TABLE) {
    for (const kind of KINDS) {
      it(`${row.name}: ${kind} sem proficiência`, () => {
        const result = checkBonus(
          request(kind, row.edition, row.level, featuresOf(row.edition, ...row.classes)),
        );
        const { half, warnings = [] } = row.expected[kind];
        expect(halfOf(result)).toEqual(
          half ? [{ source: 'half-proficiency', rule: half[0], value: half[1] }] : [],
        );
        expect(result.warnings.map(({ code }) => code)).toEqual(warnings);
        expect(result.minPrincipal).toBeUndefined();
      });
    }
  }
});

describe('checkBonus: partes intrínsecas', () => {
  const none: CheckRequest['features'] = [];

  it('perícia: atributo e proficiência, ou especialização em dobro', () => {
    const base = { level: 5, features: none, edition: '2014' as const };
    expect(
      checkBonus({ ...base, kind: 'skill', skill: 'STEALTH', score: 16, proficient: true }),
    ).toMatchObject({
      parts: [
        { source: 'ability', ability: 'DEX', value: 3 },
        { source: 'proficiency', value: 3 },
      ],
      total: 6,
    });
    expect(
      checkBonus({
        ...base,
        kind: 'skill',
        skill: 'STEALTH',
        score: 16,
        proficient: true,
        expertise: true,
      }),
    ).toMatchObject({
      parts: [
        { source: 'ability', ability: 'DEX', value: 3 },
        { source: 'expertise', value: 6 },
      ],
      total: 9,
    });
  });

  it('perícia com outro atributo (FOR para Intimidação) usa o atributo pedido', () => {
    expect(
      checkBonus({
        level: 1,
        features: none,
        kind: 'skill',
        skill: 'INTIMIDATION',
        ability: 'STR',
        score: 14,
        proficient: false,
      }).parts,
    ).toEqual([{ source: 'ability', ability: 'STR', value: 2 }]);
  });

  it('especialização sem proficiência não soma nada', () => {
    expect(
      checkBonus({
        level: 5,
        features: none,
        kind: 'tool',
        ability: 'DEX',
        score: 10,
        proficient: false,
        expertise: true,
      }).total,
    ).toBe(0);
  });

  it('salvaguarda soma a proficiência; atributo puro nunca', () => {
    expect(
      checkBonus({
        level: 9,
        features: none,
        kind: 'save',
        ability: 'CON',
        score: 12,
        proficient: true,
      }).total,
    ).toBe(1 + 4);
    expect(
      checkBonus({ level: 9, features: none, kind: 'ability', ability: 'CON', score: 12 }).parts,
    ).toEqual([{ source: 'ability', ability: 'CON', value: 1 }]);
  });

  it('iniciativa é a salva na ficha, sem somar nada de novo (R3)', () => {
    expect(checkBonus({ level: 5, features: none, kind: 'initiative', initiative: 4 })).toEqual({
      parts: [{ source: 'initiative', value: 4 }],
      total: 4,
      warnings: [],
    });
  });
});

describe('checkBonus: meia proficiência, casos de borda', () => {
  it('nunca entra num teste que já soma a proficiência', () => {
    for (const edition of ['2014', '2024'] as const) {
      const result = checkBonus(
        request('skill', edition, 5, featuresOf(edition, 'bard'), { proficient: true }),
      );
      expect(halfOf(result)).toEqual([]);
      expect(result.total).toBe(3);
    }
    const tool = checkBonus(
      request('tool', '2014', 7, featuresOf('2014', 'fighter'), { proficient: true }),
    );
    expect(halfOf(tool)).toEqual([]);
  });

  it('Atleta 2014 não vale em INT, SAB e CAR', () => {
    for (const ability of ['INT', 'WIS', 'CHA'] as const) {
      const result = checkBonus(
        request('ability', '2014', 7, featuresOf('2014', 'fighter'), { ability }),
      );
      expect(halfOf(result)).toEqual([]);
    }
  });

  it('Atleta 2014 arredonda para cima e Pau para Toda Obra para baixo', () => {
    // Level 9: proficiency +4, half 2 either way; level 5: +3, half 1 down and 2 up
    const athlete = checkBonus(request('ability', '2014', 5, featuresOf('2014', 'fighter')));
    expect(halfOf(athlete)).toEqual([]); // not yet level 7
    const jack = checkBonus(request('ability', '2014', 5, featuresOf('2014', 'bard')));
    expect(halfOf(jack)).toEqual([
      { source: 'half-proficiency', rule: 'jack-of-all-trades', value: 1 },
    ]);
    const athlete7 = checkBonus(request('ability', '2014', 7, featuresOf('2014', 'fighter')));
    expect(halfOf(athlete7)[0].value).toBe(2);
  });

  it('features de Bardo e Campeão juntas (2014): as duas valem, vale a maior, nunca as duas', () => {
    const features = featuresOf('2014', 'bard', 'fighter');
    const strength = checkBonus(request('ability', '2014', 7, features, { ability: 'STR' }));
    expect(halfOf(strength)).toEqual([
      { source: 'half-proficiency', rule: 'remarkable-athlete', value: 2 },
    ]);
    const intelligence = checkBonus(request('ability', '2014', 7, features, { ability: 'INT' }));
    expect(halfOf(intelligence)).toEqual([
      { source: 'half-proficiency', rule: 'jack-of-all-trades', value: 1 },
    ]);
    const initiative = checkBonus(request('initiative', '2014', 7, features));
    expect(initiative.warnings).toEqual([{ code: 'remarkable-athlete-initiative' }]);
  });

  it('a opção desligada tira a regra; sem a chave, vale ligada', () => {
    const features = featuresOf('2014', 'bard', 'fighter');
    const off = { 'remarkable-athlete': false };
    expect(
      halfOf(checkBonus(request('ability', '2014', 7, features, { halfProficiency: off }))),
    ).toEqual([{ source: 'half-proficiency', rule: 'jack-of-all-trades', value: 1 }]);
    const bardOff = checkBonus({
      ...request('initiative', '2014', 2, featuresOf('2014', 'bard')),
      halfProficiency: { 'jack-of-all-trades': false },
    });
    expect(bardOff.warnings).toEqual([]);
    const on = { 'jack-of-all-trades': true };
    expect(
      halfOf(
        checkBonus(
          request('ability', '2014', 2, featuresOf('2014', 'bard'), { halfProficiency: on }),
        ),
      ),
    ).toHaveLength(1);
  });

  it('Campeão 2024 avisa a vantagem só no Atletismo, não em outra perícia de FOR ou DES', () => {
    const features = featuresOf('2024', 'fighter');
    const acrobatics = checkBonus(request('skill', '2024', 3, features, { skill: 'ACROBATICS' }));
    expect(acrobatics.warnings).toEqual([]);
    const athletics = checkBonus(request('skill', '2024', 3, features, { proficient: true }));
    expect(athletics.warnings).toEqual([{ code: 'remarkable-athlete-advantage' }]);
  });

  it('Campeão 2024: Atletismo feito com outro atributo (DES) não avisa a vantagem de FOR', () => {
    const features = featuresOf('2024', 'fighter');
    const dexterity = checkBonus(request('skill', '2024', 3, features, { ability: 'DEX' }));
    expect(dexterity.warnings).toEqual([]);
  });

  it('Atleta Extraordinário 2014 vale em teste de CON sem proficiência, arredondando para cima', () => {
    const result = checkBonus(
      request('ability', '2014', 7, featuresOf('2014', 'fighter'), { ability: 'CON' }),
    );
    expect(result.parts).toContainEqual({
      source: 'half-proficiency',
      rule: 'remarkable-athlete',
      value: 2,
    });
  });

  it('o Campeão de 2014 não avisa vantagem (a característica de 2014 é meia proficiência)', () => {
    const result = checkBonus(request('skill', '2014', 20, featuresOf('2014', 'fighter')));
    expect(result.warnings).toEqual([]);
  });

  it('edição ausente segue 2014', () => {
    const features = featuresOf('2014', 'bard');
    expect(checkBonus(request('ability', undefined, 2, features))).toEqual(
      checkBonus(request('ability', '2014', 2, features)),
    );
    expect(checkBonus(request('initiative', undefined, 2, features)).warnings).toEqual([
      { code: 'jack-of-all-trades-initiative' },
    ]);
  });
});

describe('checkBonus: sem proficiência, só o atributo (e a meia, quando vale)', () => {
  it.each(['skill', 'tool', 'save'] as const)('%s sem proficiência não soma o bônus', (kind) => {
    const result = checkBonus(request(kind, '2014', 9, []));
    expect(result.parts.map(({ source }) => source)).toEqual(['ability']);
    expect(result.total).toBe(0);
  });

  it('salvaguarda com proficiência tem a parte de proficiência com nome', () => {
    expect(checkBonus(request('save', '2014', 9, [], { proficient: true })).parts).toEqual([
      { source: 'ability', ability: 'STR', value: 0 },
      { source: 'proficiency', value: 4 },
    ]);
  });

  it('empate entre duas regras: fica a primeira da lista de características', () => {
    // Level 9: proficiency +4, half 2 rounded either way
    const result = checkBonus(request('ability', '2014', 9, featuresOf('2014', 'bard', 'fighter')));
    expect(halfOf(result)).toEqual([
      { source: 'half-proficiency', rule: 'jack-of-all-trades', value: 2 },
    ]);
  });

  it('a maior vale em qualquer ordem das características', () => {
    const result = checkBonus(request('ability', '2014', 7, featuresOf('2014', 'fighter', 'bard')));
    expect(halfOf(result)).toEqual([
      { source: 'half-proficiency', rule: 'remarkable-athlete', value: 2 },
    ]);
  });
});

describe('checkBonus: Talento Confiável', () => {
  const RELIABLE = { value: 10, reason: 'reliable-talent' };
  const LEVELS: [Edition, number][] = [
    ['2014', 11],
    ['2024', 7],
  ];

  for (const [edition, threshold] of LEVELS) {
    const features = featuresOf(edition, 'rogue');

    it(`${edition}: antes do nível ${threshold}, nada`, () => {
      expect(
        checkBonus(request('skill', edition, threshold - 1, features, { proficient: true }))
          .minPrincipal,
      ).toBeUndefined();
    });

    it(`${edition}: do nível ${threshold}, perícia e ferramenta com proficiência`, () => {
      for (const kind of ['skill', 'tool'] as const) {
        expect(
          checkBonus(request(kind, edition, threshold, features, { proficient: true }))
            .minPrincipal,
        ).toEqual(RELIABLE);
      }
      expect(
        checkBonus(
          request('skill', edition, threshold, features, { proficient: true, expertise: true }),
        ).minPrincipal,
      ).toEqual(RELIABLE);
    });

    it(`${edition}: nunca sem proficiência, em salvaguarda, atributo puro ou iniciativa`, () => {
      const cases = [
        request('skill', edition, 20, features),
        request('tool', edition, 20, features),
        request('save', edition, 20, features, { proficient: true }),
        request('ability', edition, 20, features),
        request('initiative', edition, 20, features),
      ];
      for (const check of cases) expect(checkBonus(check).minPrincipal).toBeUndefined();
    });
  }
});

/*
 * Divergence from the design ("improved-critical" 3): Improved Critical and the 2024 Remarkable
 * Athlete are the text of the `champion` feature (level 3). The rules read these ids and levels;
 * a re-import that splits or renames a feature breaks this test, not the rule.
 */
describe('ids e níveis das características que as regras leem', () => {
  const levelOf = (edition: Edition, classId: string, featureId: string) =>
    featuresOf(edition, classId).find((f) => f.id === featureId)?.level;

  it.each([
    ['2014', 'bard', 'jack-of-all-trades', 2],
    ['2024', 'bard', 'jack-of-all-trades', 2],
    ['2014', 'fighter', 'champion', 3],
    ['2024', 'fighter', 'champion', 3],
    ['2014', 'fighter', 'remarkable-athlete', 7],
    ['2024', 'fighter', 'remarkable-athlete', undefined],
    ['2014', 'fighter', 'superior-critical', 15],
    ['2024', 'fighter', 'superior-critical', 15],
    ['2014', 'fighter', 'improved-critical', undefined],
    ['2024', 'fighter', 'improved-critical', undefined],
    ['2014', 'rogue', 'reliable-talent', 11],
    ['2024', 'rogue', 'reliable-talent', 7],
  ] as const)('%s %s: %s no nível %s', (edition, classId, featureId, level) => {
    expect(levelOf(edition, classId, featureId)).toBe(level);
  });

  it('o Campeão é a primeira subclasse do guerreiro, e o Ladrão a do ladino', () => {
    for (const edition of ['2014', '2024'] as const) {
      const byId = (id: string) => classesOf(edition).find((c) => c.id === id)!;
      expect(byId('fighter').subclasses[0].id).toBe('champion');
      expect(byId('rogue').subclasses[0].id).toBe('thief');
      expect(byId('bard').subclasses[0].id).toBe('lore');
    }
  });
});
