import { describe, expect, it } from 'vitest';

import { errorToHttp } from '@shared/http/error-response';

import { RollError, RollErrorCodes } from './RollError';

describe('RollError', () => {
  it.each([
    // A sheet the actor can't read answers like one that doesn't exist, so nothing leaks
    [RollErrorCodes.CHARACTER_NOT_FOUND, 404],
    [RollErrorCodes.NOT_HELD, 404],
    [RollErrorCodes.FORBIDDEN, 403],
    [RollErrorCodes.HIDDEN_FORBIDDEN, 403],
    [RollErrorCodes.REVEAL_FORBIDDEN, 403],
    [RollErrorCodes.RATE_LIMITED, 429],
    // Not listed in the module: a validation error
    [RollErrorCodes.UNKNOWN_ROLL, 400],
    [RollErrorCodes.RECEIPT_INVALID, 400],
    [RollErrorCodes.RECEIPT_EXPIRED, 400],
  ])('%s responde %i', (code, status) => {
    expect(errorToHttp(new RollError(code))).toEqual({ status, body: { error: code } });
  });

  it('leva os detalhes para a resposta, ao lado do código', () => {
    const error = new RollError(RollErrorCodes.INVALID_ROLL, { reason: 'too_many_dice' });
    expect(errorToHttp(error)).toEqual({
      status: 400,
      body: { error: RollErrorCodes.INVALID_ROLL, reason: 'too_many_dice' },
    });
  });

  it('identifica a classe do erro', () => {
    const error = new RollError(RollErrorCodes.FORBIDDEN);
    expect(error.name).toBe('RollError');
    expect(error.message).toBe(RollErrorCodes.FORBIDDEN);
  });
});
