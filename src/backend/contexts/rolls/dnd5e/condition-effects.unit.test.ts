import { describe, expect, it } from 'vitest';

import { type ConditionRoll, conditionWarnings } from './condition-effects';

const key = (edition: '5.1' | '5.2', id: string) => `dnd5e:srd-${edition}:condition:${id}`;
const warnings = (roll: ConditionRoll, ...conditions: { key: string; level?: number | null }[]) =>
  conditionWarnings(conditions, roll);
const effects = (roll: ConditionRoll, ...conditions: { key: string; level?: number | null }[]) =>
  warnings(roll, ...conditions).map((w) => [w.condition, w.effect]);

const SKILL: ConditionRoll = { kind: 'check' };
const INITIATIVE: ConditionRoll = { kind: 'initiative' };
const save = (ability: string): ConditionRoll => ({ kind: 'save', ability });

// What each condition does to a check, a save or initiative, by the text of each source's
// conditions.json (plan, decision 16). The app applies none of it: the roll only says so.
describe('conditionWarnings', () => {
  it('Envenenado e Amedrontado: desvantagem em teste e iniciativa, nada na salvaguarda', () => {
    for (const edition of ['5.1', '5.2'] as const) {
      for (const id of ['poisoned', 'frightened']) {
        expect(effects(SKILL, { key: key(edition, id) })).toEqual([
          [key(edition, id), 'disadvantage'],
        ]);
        expect(effects(INITIATIVE, { key: key(edition, id) })).toEqual([
          [key(edition, id), 'disadvantage'],
        ]);
        expect(effects(save('DEX'), { key: key(edition, id) })).toEqual([]);
      }
    }
  });

  it('Paralisado, Petrificado, Atordoado e Inconsciente: falha em salvaguarda de FOR e DES só', () => {
    for (const edition of ['5.1', '5.2'] as const) {
      for (const id of ['paralyzed', 'petrified', 'stunned', 'unconscious']) {
        expect(effects(save('STR'), { key: key(edition, id) })).toEqual([
          [key(edition, id), 'auto-fail'],
        ]);
        expect(effects(save('DEX'), { key: key(edition, id) })).toEqual([
          [key(edition, id), 'auto-fail'],
        ]);
        expect(effects(save('WIS'), { key: key(edition, id) })).toEqual([]);
        expect(effects(SKILL, { key: key(edition, id) })).toEqual([]);
      }
    }
  });

  it('Contido: desvantagem em salvaguarda de DES', () => {
    expect(effects(save('DEX'), { key: key('5.1', 'restrained') })).toEqual([
      [key('5.1', 'restrained'), 'disadvantage'],
    ]);
    expect(effects(save('CON'), { key: key('5.2', 'restrained') })).toEqual([]);
  });

  it('Cego e Surdo: o teste pode falhar (visão, audição); a iniciativa não', () => {
    expect(effects(SKILL, { key: key('5.1', 'blinded') }, { key: key('5.2', 'deafened') })).toEqual(
      [
        [key('5.1', 'blinded'), 'may-fail'],
        [key('5.2', 'deafened'), 'may-fail'],
      ],
    );
    expect(effects(INITIATIVE, { key: key('5.1', 'blinded') })).toEqual([]);
  });

  it('Exaustão 2014: nível 1 dá desvantagem em teste; só do 3 em diante na salvaguarda', () => {
    const level = (n: number) => ({ key: key('5.1', 'exhaustion'), level: n });
    expect(effects(SKILL, level(1))).toEqual([[key('5.1', 'exhaustion'), 'disadvantage']]);
    expect(effects(INITIATIVE, level(1))).toEqual([[key('5.1', 'exhaustion'), 'disadvantage']]);
    expect(effects(save('CON'), level(2))).toEqual([]);
    expect(effects(save('CON'), level(3))).toEqual([[key('5.1', 'exhaustion'), 'disadvantage']]);
  });

  it('Exaustão 2024: −2 por nível em teste, salvaguarda e iniciativa, com o nível no aviso', () => {
    const exhaustion = { key: key('5.2', 'exhaustion'), level: 2 };
    for (const roll of [SKILL, INITIATIVE, save('WIS')]) {
      expect(warnings(roll, exhaustion)).toEqual([
        {
          code: 'condition-not-applied',
          condition: key('5.2', 'exhaustion'),
          level: 2,
          effect: 'penalty',
          value: -4,
        },
      ]);
    }
  });

  it('Incapacitado e Invisível 2024 mexem na iniciativa; em 2014 não', () => {
    expect(effects(INITIATIVE, { key: key('5.2', 'incapacitated') })).toEqual([
      [key('5.2', 'incapacitated'), 'disadvantage'],
    ]);
    expect(effects(INITIATIVE, { key: key('5.2', 'invisible') })).toEqual([
      [key('5.2', 'invisible'), 'advantage'],
    ]);
    expect(effects(INITIATIVE, { key: key('5.1', 'incapacitated') })).toEqual([]);
    expect(effects(INITIATIVE, { key: key('5.1', 'invisible') })).toEqual([]);
    expect(effects(SKILL, { key: key('5.2', 'invisible') })).toEqual([]);
  });

  it('em 2024 Paralisado, Petrificado, Atordoado e Inconsciente trazem o Incapacitado: iniciativa com desvantagem', () => {
    for (const id of ['paralyzed', 'petrified', 'stunned', 'unconscious']) {
      expect(effects(INITIATIVE, { key: key('5.2', id) })).toEqual([
        [key('5.2', id), 'disadvantage'],
      ]);
      expect(effects(INITIATIVE, { key: key('5.1', id) })).toEqual([]);
    }
  });

  it('condições que não afetam estas rolagens não avisam', () => {
    for (const id of ['charmed', 'grappled', 'prone']) {
      for (const roll of [SKILL, INITIATIVE, save('DEX')]) {
        expect(effects(roll, { key: key('5.2', id) })).toEqual([]);
      }
    }
  });

  it('fórmula livre com d20: toda condição que afeta algum d20 avisa que pode afetar', () => {
    expect(
      effects(
        { kind: 'free' },
        { key: key('5.2', 'poisoned') },
        { key: key('5.2', 'stunned') },
        { key: key('5.2', 'charmed') },
        { key: key('5.1', 'exhaustion'), level: 1 },
      ),
    ).toEqual([
      [key('5.2', 'poisoned'), 'may-affect'],
      [key('5.2', 'stunned'), 'may-affect'],
      [key('5.1', 'exhaustion'), 'may-affect'],
    ]);
  });

  it('a mesma condição em dois participantes (três goblins, uma ficha) avisa uma vez, com o maior nível', () => {
    expect(
      warnings(
        SKILL,
        { key: key('5.2', 'exhaustion'), level: 1 },
        { key: key('5.2', 'exhaustion'), level: 3 },
      ),
    ).toEqual([
      {
        code: 'condition-not-applied',
        condition: key('5.2', 'exhaustion'),
        level: 3,
        effect: 'penalty',
        value: -6,
      },
    ]);
  });

  it('chave que não é de condição do SRD é ignorada, nunca inventa efeito', () => {
    expect(
      effects(SKILL, { key: 'dnd5e:srd-5.3:condition:poisoned' }, { key: 'poisoned' }),
    ).toEqual([]);
  });
});

// The `attack` row (plan of #366, task 2), by the text of each source's conditions.json
describe('conditionWarnings: jogada de ataque', () => {
  const ATTACK: ConditionRoll = { kind: 'attack' };

  it('Cego, Amedrontado, Envenenado, Caído e Contido: desvantagem nas duas edições', () => {
    for (const edition of ['5.1', '5.2'] as const) {
      for (const id of ['blinded', 'frightened', 'poisoned', 'prone', 'restrained']) {
        expect(effects(ATTACK, { key: key(edition, id) })).toEqual([
          [key(edition, id), 'disadvantage'],
        ]);
      }
    }
  });

  it('Invisível: vantagem nas duas edições', () => {
    for (const edition of ['5.1', '5.2'] as const) {
      expect(effects(ATTACK, { key: key(edition, 'invisible') })).toEqual([
        [key(edition, 'invisible'), 'advantage'],
      ]);
    }
  });

  it('Agarrado só em 2024 (alvo que não é quem agarra)', () => {
    expect(effects(ATTACK, { key: key('5.2', 'grappled') })).toEqual([
      [key('5.2', 'grappled'), 'disadvantage'],
    ]);
    expect(effects(ATTACK, { key: key('5.1', 'grappled') })).toEqual([]);
  });

  it('Exaustão: 2014 desvantagem a partir do nível 3; 2024 −2 por nível', () => {
    expect(effects(ATTACK, { key: key('5.1', 'exhaustion'), level: 2 })).toEqual([]);
    expect(effects(ATTACK, { key: key('5.1', 'exhaustion'), level: 3 })).toEqual([
      [key('5.1', 'exhaustion'), 'disadvantage'],
    ]);
    expect(warnings(ATTACK, { key: key('5.2', 'exhaustion'), level: 2 })).toEqual([
      expect.objectContaining({ effect: 'penalty', value: -4 }),
    ]);
  });

  it('o resto não mexe no ataque; a linha de ataque fica fora da fórmula livre', () => {
    for (const id of ['paralyzed', 'stunned', 'charmed', 'deafened', 'incapacitated']) {
      expect(effects(ATTACK, { key: key('5.2', id) })).toEqual([]);
    }
    // Invisible and grappled only affect attacks (and 2024 initiative): the free formula
    expect(effects({ kind: 'free' }, { key: key('5.1', 'invisible') })).toEqual([]);
    expect(effects({ kind: 'free' }, { key: key('5.1', 'prone') })).toEqual([]);
  });
});
