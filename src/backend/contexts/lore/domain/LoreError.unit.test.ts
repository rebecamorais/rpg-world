import { describe, expect, it } from 'vitest';

import { errorToHttp } from '@shared/http/error-response';

import { LoreError, LoreErrorCodes } from './LoreError';

describe('LoreError', () => {
  it('personagem não encontrado responde 404', () => {
    expect(errorToHttp(new LoreError(LoreErrorCodes.CHARACTER_NOT_FOUND))).toEqual({
      status: 404,
      body: { error: LoreErrorCodes.CHARACTER_NOT_FOUND },
    });
  });

  it('identifica a classe do erro', () => {
    const error = new LoreError(LoreErrorCodes.CHARACTER_NOT_FOUND);
    expect(error.name).toBe('LoreError');
    expect(error.message).toBe(LoreErrorCodes.CHARACTER_NOT_FOUND);
  });
});
