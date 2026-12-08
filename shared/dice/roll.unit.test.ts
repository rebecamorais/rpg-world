import { faceSource } from '@tests/helpers/dice-random';
import { describe, expect, it } from 'vitest';

import { DiceError } from './errors';
import { parse } from './parse';
import { type RollMode, type RollType, type TagResolver, evaluate } from './roll';

const TAGS = ['DEX', 'PROF', 'STR'];
const VALUES: Record<string, number> = { DEX: 3, PROF: 2, STR: -1 };
const resolve: TagResolver = (tag) => ({ value: VALUES[tag], label: `ability.${tag}` });
const read = (text: string) => parse(text, { tags: TAGS });

/** The DiceError a call throws; fails when it does not throw one. */
const refusal = (call: () => unknown) => {
  try {
    call();
  } catch (error) {
    if (error instanceof DiceError) return error;
    throw error;
  }
  throw new Error('no DiceError');
};

describe('evaluate: partes com nome e total', () => {
  it('cada termo vira uma parte com sinal, e o total é a soma', () => {
    const result = evaluate(read('2d6 + DEX - 2 - STR'), {
      type: 'free',
      resolve,
      random: faceSource(4, 5),
    });
    expect(result.parts).toEqual([
      { kind: 'dice', sign: 1, count: 2, faces: 6, rolls: [4, 5], subtotal: 9 },
      { kind: 'tag', sign: 1, tag: 'DEX', label: 'ability.DEX', value: 3 },
      { kind: 'number', sign: -1, value: 2 },
      { kind: 'tag', sign: -1, tag: 'STR', label: 'ability.STR', value: -1 },
    ]);
    expect(result.total).toBe(9 + 3 - 2 + 1);
  });

  it('o motor não corta o total negativo', () => {
    const result = evaluate(read('1d4 - 3'), { type: 'free', resolve, random: faceSource(1) });
    expect(result.total).toBe(-2);
  });

  it('o primeiro termo negativo subtrai', () => {
    expect(evaluate(read('-1d4 + 3'), { type: 'free', resolve, random: faceSource(4) }).total).toBe(
      -1,
    );
  });

  it('rola os dados na ordem da fórmula', () => {
    const result = evaluate(read('1d8 + 2d4'), {
      type: 'free',
      resolve,
      random: faceSource(7, 1, 3),
    });
    expect(result.parts.map((part) => (part.kind === 'dice' ? part.rolls : null))).toEqual([
      [7],
      [1, 3],
    ]);
  });
});

describe('evaluate: uma tag que não resolve nunca vale 0', () => {
  it('resolve que lança vira unknown-tag, sem rolar', () => {
    const random = faceSource();
    const error = refusal(() =>
      evaluate(read('1d6 + DEX'), {
        type: 'free',
        resolve: () => {
          throw new Error('no sheet');
        },
        random,
      }),
    );
    expect(error.code).toBe('unknown-tag');
    expect(error.details.tag).toBe('DEX');
    expect(random.remaining()).toBe(0);
  });

  it.each([undefined, Number.NaN, Number.POSITIVE_INFINITY, 1.5, '3'])(
    'resolve que devolve %j vira unknown-tag',
    (value) => {
      const error = refusal(() =>
        evaluate(read('DEX'), {
          type: 'free',
          resolve: () => ({ value: value as number, label: 'x' }),
          random: faceSource(),
        }),
      );
      expect(error.code).toBe('unknown-tag');
      expect(error.details).toEqual({ tag: 'DEX' });
    },
  );

  it('resolve que devolve undefined vira unknown-tag, não TypeError', () => {
    const error = refusal(() =>
      evaluate(read('DEX'), {
        type: 'free',
        resolve: () => undefined as never,
        random: faceSource(),
      }),
    );
    expect(error.details).toEqual({ tag: 'DEX' });
  });

  it('um DiceError do resolve passa como está', () => {
    const error = refusal(() =>
      evaluate(read('DEX'), {
        type: 'free',
        resolve: () => {
          throw new DiceError('unknown-tag', { tag: 'DEX', position: 0 });
        },
        random: faceSource(),
      }),
    );
    expect(error.details.position).toBe(0);
  });
});

const PRINCIPAL = 'd20 + DEX';

describe('evaluate: tipo e modo da rolagem (seção 1)', () => {
  const allowed: [RollType, RollMode[]][] = [
    ['check', ['normal', 'advantage', 'disadvantage']],
    ['save', ['normal', 'advantage', 'disadvantage']],
    ['attack', ['normal', 'advantage', 'disadvantage']],
    ['damage', ['normal', 'critical']],
    ['free', ['normal', 'advantage', 'disadvantage']],
  ];
  const modes: RollMode[] = ['normal', 'advantage', 'disadvantage', 'critical'];

  for (const [type, accepted] of allowed) {
    for (const mode of modes) {
      if (accepted.includes(mode)) {
        it(`${type} aceita ${mode}`, () => {
          const random = faceSource(10, 10);
          expect(() => evaluate(read(PRINCIPAL), { type, mode, resolve, random })).not.toThrow();
        });
      } else {
        it(`${type} recusa ${mode} sem rolar`, () => {
          const random = faceSource(10, 10);
          const error = refusal(() => evaluate(read(PRINCIPAL), { type, mode, resolve, random }));
          expect(error.code).toBe('mode-not-allowed');
          expect(random.remaining()).toBe(2);
        });
      }
    }
  }

  it.each<RollType>(['check', 'save', 'attack'])(
    '%s sem exatamente um dado principal é recusado sem rolar',
    (type) => {
      for (const text of ['2d6 + DEX', 'd20 + d20', '2d20', '-d20 + 5', '3']) {
        const random = faceSource(1, 1, 1);
        const error = refusal(() => evaluate(read(text), { type, resolve, random }));
        expect(error.code).toBe('principal-die-required');
        expect(random.remaining()).toBe(3);
      }
    },
  );

  it('livre aceita zero dados principais no modo normal', () => {
    expect(
      evaluate(read('2d6 + 1'), { type: 'free', resolve, random: faceSource(1, 2) }).total,
    ).toBe(4);
  });

  it.each<RollMode>(['advantage', 'disadvantage'])(
    'livre sem dado principal recusa %s sem rolar',
    (mode) => {
      const random = faceSource(1, 2);
      const error = refusal(() => evaluate(read('2d6'), { type: 'free', mode, resolve, random }));
      expect(error.code).toBe('principal-die-required');
      expect(random.remaining()).toBe(2);
    },
  );

  it('dano aceita um d20 como dado de dano, sem marcadores', () => {
    const result = evaluate(read('1d20 + 2'), { type: 'damage', resolve, random: faceSource(20) });
    expect(result.total).toBe(22);
    expect(result.markers).toBeUndefined();
    expect(result.parts[0]).not.toHaveProperty('principal');
  });

  it('o resultado guarda o tipo e o modo; o modo padrão é normal', () => {
    const result = evaluate(read('d20'), { type: 'check', resolve, random: faceSource(5) });
    expect(result.type).toBe('check');
    expect(result.mode).toBe('normal');
  });
});

describe('evaluate: vantagem e desvantagem', () => {
  it('vantagem rola dois d20 e vale o maior, os dois nas partes', () => {
    const result = evaluate(read('d20 + DEX + 1'), {
      type: 'check',
      mode: 'advantage',
      resolve,
      random: faceSource(4, 15),
    });
    expect(result.parts[0]).toEqual({
      kind: 'dice',
      sign: 1,
      count: 1,
      faces: 20,
      rolls: [4, 15],
      subtotal: 15,
      principal: { kept: 1, natural: 15 },
    });
    expect(result.total).toBe(15 + 3 + 1);
  });

  it('empate: vale o primeiro dos dois', () => {
    for (const mode of ['advantage', 'disadvantage'] as const) {
      const result = evaluate(read('d20'), {
        type: 'check',
        mode,
        resolve,
        random: faceSource(9, 9),
      });
      expect(result.parts[0]).toMatchObject({ rolls: [9, 9], principal: { kept: 0 } });
    }
  });

  it('desvantagem vale o menor', () => {
    const result = evaluate(read('d20 + DEX'), {
      type: 'save',
      mode: 'disadvantage',
      resolve,
      random: faceSource(4, 15),
    });
    expect(result.parts[0]).toMatchObject({ rolls: [4, 15], subtotal: 4, principal: { kept: 0 } });
    expect(result.total).toBe(7);
  });

  it('nada mais muda: os outros dados rolam uma vez, na ordem da fórmula', () => {
    const result = evaluate(read('1d6 + d20 + 2d4'), {
      type: 'free',
      mode: 'advantage',
      resolve,
      random: faceSource(6, 3, 17, 2, 4),
    });
    expect(result.parts.map((part) => (part.kind === 'dice' ? part.rolls : null))).toEqual([
      [6],
      [3, 17],
      [2, 4],
    ]);
    expect(result.total).toBe(6 + 17 + 6);
  });

  it('sem vantagem o dado principal rola uma vez', () => {
    const result = evaluate(read('d20'), { type: 'attack', resolve, random: faceSource(12) });
    expect(result.parts[0]).toMatchObject({ rolls: [12], subtotal: 12, principal: { kept: 0 } });
  });
});

describe('evaluate: mínimo do d20 (Talento Confiável)', () => {
  const minPrincipal = { value: 10, reason: 'reliable-talent' };

  it('o d20 que vale de 9 ou menos vira 10, e a parte guarda 7→10 e o motivo', () => {
    const result = evaluate(read('d20 + DEX'), {
      type: 'check',
      resolve,
      minPrincipal,
      random: faceSource(7),
    });
    expect(result.parts[0]).toMatchObject({
      rolls: [7],
      subtotal: 10,
      principal: { kept: 0, natural: 7, minimum: { from: 7, to: 10, reason: 'reliable-talent' } },
    });
    expect(result.total).toBe(13);
  });

  it('10 ou mais fica como está, sem registro de mínimo', () => {
    const result = evaluate(read('d20'), {
      type: 'check',
      resolve,
      minPrincipal,
      random: faceSource(10),
    });
    expect(result.parts[0]).toMatchObject({ subtotal: 10, principal: { kept: 0, natural: 10 } });
    expect(result.parts[0]).not.toHaveProperty('principal.minimum');
  });

  it('vale depois da desvantagem: o menor dos dois sobe para 10', () => {
    const result = evaluate(read('d20'), {
      type: 'check',
      mode: 'disadvantage',
      resolve,
      minPrincipal,
      random: faceSource(3, 14),
    });
    expect(result.parts[0]).toMatchObject({
      rolls: [3, 14],
      subtotal: 10,
      principal: { kept: 0, natural: 3, minimum: { from: 3, to: 10 } },
    });
  });

  it('vale depois da vantagem: o maior, se ainda for 9 ou menos', () => {
    const result = evaluate(read('d20'), {
      type: 'check',
      mode: 'advantage',
      resolve,
      minPrincipal,
      random: faceSource(3, 8),
    });
    expect(result.parts[0]).toMatchObject({ subtotal: 10, principal: { kept: 1, natural: 8 } });
  });

  it('nunca em outro d20 nem no dano', () => {
    const other = evaluate(read('d20 + 2d20'), {
      type: 'check',
      resolve,
      minPrincipal,
      random: faceSource(15, 1, 2),
    });
    expect(other.parts[1]).toMatchObject({ rolls: [1, 2], subtotal: 3 });
    const damage = evaluate(read('d20'), {
      type: 'damage',
      resolve,
      minPrincipal,
      random: faceSource(2),
    });
    expect(damage.total).toBe(2);
  });

  it('o 1 natural continua marcado mesmo quando o mínimo o sobe', () => {
    const result = evaluate(read('d20'), {
      type: 'check',
      resolve,
      minPrincipal,
      random: faceSource(1),
    });
    expect(result.markers).toEqual({ natural20: false, natural1: true, critical: false });
    expect(result.total).toBe(10);
  });
});

describe('evaluate: crítico no dano', () => {
  it('dobra a quantidade de todos os termos de dado; números e tags não dobram', () => {
    const result = evaluate(read('2d6 + 1d4 - 1d4 + DEX + 2'), {
      type: 'damage',
      mode: 'critical',
      resolve,
      random: faceSource(1, 2, 3, 4, 1, 2, 3, 4),
    });
    expect(result.parts).toEqual([
      { kind: 'dice', sign: 1, count: 4, faces: 6, rolls: [1, 2, 3, 4], subtotal: 10 },
      { kind: 'dice', sign: 1, count: 2, faces: 4, rolls: [1, 2], subtotal: 3 },
      { kind: 'dice', sign: -1, count: 2, faces: 4, rolls: [3, 4], subtotal: 7 },
      { kind: 'tag', sign: 1, tag: 'DEX', label: 'ability.DEX', value: 3 },
      { kind: 'number', sign: 1, value: 2 },
    ]);
    expect(result.total).toBe(10 + 3 - 7 + 3 + 2);
    expect(result.mode).toBe('critical');
  });
});

describe('evaluate: marcadores e faixa de crítico', () => {
  it('20 natural no dado principal', () => {
    const result = evaluate(read('d20 + 2d20'), {
      type: 'free',
      resolve,
      random: faceSource(20, 1, 1),
    });
    expect(result.markers).toEqual({ natural20: true, natural1: false, critical: false });
  });

  it('o 1 de outro d20 não marca nada; só o principal conta', () => {
    const result = evaluate(read('d20 + 2d20'), {
      type: 'free',
      resolve,
      random: faceSource(12, 1, 1),
    });
    expect(result.markers).toEqual({ natural20: false, natural1: false, critical: false });
  });

  it('com vantagem, o marcador é do d20 que vale', () => {
    const result = evaluate(read('d20'), {
      type: 'attack',
      mode: 'advantage',
      resolve,
      random: faceSource(20, 1),
    });
    expect(result.markers).toEqual({ natural20: true, natural1: false, critical: true });
    const low = evaluate(read('d20'), {
      type: 'attack',
      mode: 'disadvantage',
      resolve,
      random: faceSource(20, 1),
    });
    expect(low.markers).toEqual({ natural20: false, natural1: true, critical: false });
  });

  it('o padrão da faixa é 20: 19 não é crítico, 20 é', () => {
    const at = (face: number) =>
      evaluate(read('d20 + DEX'), { type: 'attack', resolve, random: faceSource(face) }).markers;
    expect(at(19)?.critical).toBe(false);
    expect(at(20)?.critical).toBe(true);
  });

  it('com critThreshold 19, 19 e 20 são crítico e 18 não', () => {
    const at = (face: number) =>
      evaluate(read('d20'), {
        type: 'attack',
        resolve,
        critThreshold: 19,
        random: faceSource(face),
      }).markers?.critical;
    expect(at(18)).toBe(false);
    expect(at(19)).toBe(true);
    expect(at(20)).toBe(true);
  });

  it('a faixa compara o d20 natural, não o total', () => {
    const result = evaluate(read('d20 + 10'), {
      type: 'attack',
      resolve,
      critThreshold: 18,
      random: faceSource(17),
    });
    expect(result.markers?.critical).toBe(false);
  });

  it.each<RollType>(['check', 'save', 'free'])('crítico só no ataque: %s nunca marca', (type) => {
    const result = evaluate(read('d20'), {
      type,
      resolve,
      critThreshold: 2,
      random: faceSource(20),
    });
    expect(result.markers).toEqual({ natural20: true, natural1: false, critical: false });
  });

  it.each([1, 21, 19.5, Number.NaN])(
    'critThreshold %s é defeito de quem chama',
    (critThreshold) => {
      expect(() =>
        evaluate(read('d20'), { type: 'attack', resolve, critThreshold, random: faceSource(20) }),
      ).toThrow(new RangeError(`critThreshold ${critThreshold} is not a d20 face from 2 to 20`));
    },
  );

  it('livre sem dado principal não tem marcadores', () => {
    expect(
      evaluate(read('1d6'), { type: 'free', resolve, random: faceSource(1) }).markers,
    ).toBeUndefined();
  });
});

describe('evaluate: limites depois das transformações', () => {
  it('60d6 de dano vira 120 no crítico: too-many-dice-in-term depois do crítico, sem rolar', () => {
    const random = faceSource();
    const error = refusal(() =>
      evaluate(read('60d6'), { type: 'damage', mode: 'critical', resolve, random }),
    );
    expect(error.code).toBe('too-many-dice-in-term');
    expect(error.details).toMatchObject({ after: 'critical', limit: 100, actual: 120 });
  });

  it('dois termos de 30 dados viram 120 no crítico: too-many-dice depois do crítico', () => {
    const error = refusal(() =>
      evaluate(read('30d6 + 30d8'), {
        type: 'damage',
        mode: 'critical',
        resolve,
        random: faceSource(),
      }),
    );
    expect(error.code).toBe('too-many-dice');
    expect(error.details).toMatchObject({ after: 'critical', limit: 100, actual: 120 });
  });

  it('50d6 no crítico dá 100 dados, no limite exato', () => {
    const faces = Array.from({ length: 100 }, () => 1);
    const result = evaluate(read('50d6'), {
      type: 'damage',
      mode: 'critical',
      resolve,
      random: faceSource(...faces),
    });
    expect(result.total).toBe(100);
  });

  it('100 dados com vantagem: too-many-dice depois da vantagem, sem rolar', () => {
    const random = faceSource();
    const error = refusal(() =>
      evaluate(read('d20 + 99d4'), { type: 'check', mode: 'advantage', resolve, random }),
    );
    expect(error.code).toBe('too-many-dice');
    expect(error.details).toMatchObject({ after: 'advantage', limit: 100, actual: 101 });
  });

  it('100 dados sem vantagem cabem: o segundo d20 só conta na vantagem', () => {
    const faces = Array.from({ length: 100 }, () => 1);
    const result = evaluate(read('d20 + 99d4'), {
      type: 'check',
      resolve,
      random: faceSource(...faces),
    });
    expect(result.total).toBe(100);
  });

  it('99 dados com vantagem ainda cabem', () => {
    const faces = Array.from({ length: 100 }, () => 1);
    const result = evaluate(read('d20 + 98d4'), {
      type: 'check',
      mode: 'advantage',
      resolve,
      random: faceSource(...faces),
    });
    expect(result.total).toBe(1 + 98);
  });
});
