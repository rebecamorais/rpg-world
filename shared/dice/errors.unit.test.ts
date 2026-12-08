import { describe, expect, it } from 'vitest';

import { DiceError } from './errors';

describe('DiceError', () => {
  it('é um Error com nome, código e detalhes; a mensagem é para logs, não para a pessoa', () => {
    const error = new DiceError('syntax', { position: 3 });
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('DiceError');
    expect(error.code).toBe('syntax');
    expect(error.details).toEqual({ position: 3 });
    expect(error.message).toBe('dice: syntax at 3');
  });

  it('sem posição, a mensagem é só o código; sem detalhes, um objeto vazio', () => {
    const error = new DiceError('empty');
    expect(error.message).toBe('dice: empty');
    expect(error.details).toEqual({});
  });

  it('a posição 0 aparece na mensagem', () => {
    expect(new DiceError('syntax', { position: 0 }).message).toBe('dice: syntax at 0');
  });
});
