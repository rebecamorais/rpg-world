import { describe, expect, it } from 'vitest';

import { DiceError, type DiceErrorCode } from './errors';
import { format, parse, principalDie } from './parse';

const TAGS = ['DEX', 'PROF', 'STR'];
const read = (text: string) => parse(text, { tags: TAGS });

/** The error a formula is refused with; fails when it is accepted or throws something else. */
const refusal = (text: string, tags: readonly string[] = TAGS) => {
  try {
    parse(text, { tags });
  } catch (error) {
    if (error instanceof DiceError) return error;
    throw error;
  }
  throw new Error(`accepted: ${text}`);
};
const codeOf = (text: string): DiceErrorCode => refusal(text).code;

describe('parse: o que a gramática aceita', () => {
  it('d20, 1d20 e 1D20 dão o mesmo nó', () => {
    const expected = { terms: [{ sign: 1, kind: 'dice', count: 1, faces: 20 }] };
    expect(read('d20')).toEqual(expected);
    expect(read('1d20')).toEqual(expected);
    expect(read('1D20')).toEqual(expected);
  });

  it('o primeiro termo pode ser negativo', () => {
    expect(read('-1d4 + 3')).toEqual({
      terms: [
        { sign: -1, kind: 'dice', count: 1, faces: 4 },
        { sign: 1, kind: 'number', value: 3 },
      ],
    });
  });

  it('dados, tags e números com sinal', () => {
    expect(read('2d6 + DEX - 2 + PROF')).toEqual({
      terms: [
        { sign: 1, kind: 'dice', count: 2, faces: 6 },
        { sign: 1, kind: 'tag', tag: 'DEX' },
        { sign: -1, kind: 'number', value: 2 },
        { sign: 1, kind: 'tag', tag: 'PROF' },
      ],
    });
  });

  it('espaços em qualquer lugar são ignorados', () => {
    expect(read('  2 d 6+DE X   +  2 ')).toEqual(read('2d6 + DEX + 2'));
    expect(read('\t1d20\n+\nSTR')).toEqual(read('1d20 + STR'));
  });

  it('todas as faces da lista e os extremos de quantidade e número', () => {
    for (const faces of [2, 3, 4, 6, 8, 10, 12, 20, 100]) {
      expect(read(`d${faces}`).terms[0]).toMatchObject({ faces });
    }
    expect(read('100d6').terms[0]).toMatchObject({ count: 100 });
    expect(read('0').terms[0]).toEqual({ sign: 1, kind: 'number', value: 0 });
    expect(read('999').terms[0]).toEqual({ sign: 1, kind: 'number', value: 999 });
  });

  it('120 caracteres, 12 termos e 100 dados no total ainda passam', () => {
    expect(() => read(`d20${' '.repeat(117)}`)).not.toThrow();
    expect(read(Array(12).fill('1').join('+')).terms).toHaveLength(12);
    expect(() => read('50d6 + 50d8')).not.toThrow();
  });

  it('uma tag tem de estar na lista do sistema', () => {
    expect(read('DEX').terms[0]).toEqual({ sign: 1, kind: 'tag', tag: 'DEX' });
    expect(parse('d20 + LEVEL', { tags: ['LEVEL'] }).terms[1]).toMatchObject({ tag: 'LEVEL' });
  });
});

describe('parse: o que a gramática recusa, com o código', () => {
  it.each([
    ['(1d20)', 'syntax'],
    ['2 * d6', 'syntax'],
    ['d6 / 2', 'syntax'],
    ['d6!', 'syntax'],
    ['d20r1', 'syntax'],
    ['2d20kh1', 'syntax'],
    ['d20 + dex', 'syntax'],
    ['d20 + + 2', 'syntax'],
    ['d20 - - 2', 'syntax'],
    ['d20 +', 'syntax'],
    ['+ d20', 'syntax'],
    ['d', 'syntax'],
    ['2d', 'syntax'],
    ['d5', 'bad-faces'],
    ['d1', 'bad-faces'],
    ['d0', 'bad-faces'],
    ['d1000', 'bad-faces'],
    ['0d6', 'bad-quantity'],
    ['101d6', 'too-many-dice-in-term'],
    ['1000', 'number-out-of-range'],
    ['d20 + 1000', 'number-out-of-range'],
    ['', 'empty'],
    ['   ', 'empty'],
    ['d20 + WIS', 'unknown-tag'],
  ] as const)('%j → %s', (text, code) => {
    expect(codeOf(text)).toBe(code);
  });

  it('mais de 120 caracteres', () => {
    const error = refusal(`d20${' '.repeat(118)}`);
    expect(error.code).toBe('too-long');
    expect(error.details).toMatchObject({ limit: 120, actual: 121 });
  });

  it('13 termos', () => {
    const error = refusal(Array(13).fill('1').join('+'));
    expect(error.code).toBe('too-many-terms');
    expect(error.details).toMatchObject({ limit: 12, actual: 13 });
  });

  it('101 dados no total', () => {
    const error = refusal('51d6 + 50d8');
    expect(error.code).toBe('too-many-dice');
    expect(error.details).toMatchObject({ limit: 100, actual: 101 });
  });

  it('a quantidade acima de 100 diz o limite', () => {
    expect(refusal('101d6').details).toMatchObject({ limit: 100, actual: 101 });
  });

  it('a tag desconhecida diz qual é, e nunca vale 0', () => {
    const error = refusal('d20 + WIS');
    expect(error.details).toMatchObject({ tag: 'WIS', position: 6 });
    expect(refusal('d20 + DEX', []).code).toBe('unknown-tag');
  });

  it('o erro aponta a posição no texto original, com os espaços', () => {
    expect(refusal('d20 +  (').details.position).toBe(7);
    expect(refusal('1d20 + 2d7').details.position).toBe(7);
  });
});

describe('principalDie', () => {
  const principal = (text: string) => principalDie(read(text));

  it('é o único 1d20 com sinal +', () => {
    expect(principal('d20 + DEX')).toBe(0);
    expect(principal('DEX + 1D20')).toBe(1);
  });

  it('nenhum, dois, negativo ou com outra quantidade não é principal', () => {
    expect(principal('2d6 + 3')).toBeNull();
    expect(principal('d20 + d20')).toBeNull();
    expect(principal('-d20 + 5')).toBeNull();
    expect(principal('2d20')).toBeNull();
    expect(principal('2d20 + 1d20')).toBe(1);
  });
});

describe('format', () => {
  it('escreve o texto canônico, com a quantidade sempre explícita', () => {
    expect(format(read('d20+DEX+2'))).toBe('1d20 + DEX + 2');
    expect(format(read(' - 1D4 -3'))).toBe('-1d4 - 3');
  });
});
