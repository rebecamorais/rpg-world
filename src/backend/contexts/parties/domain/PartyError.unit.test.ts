import { describe, expect, it } from 'vitest';

import { errorToHttp } from '@shared/http/error-response';

import { PartyError, PartyErrorCodes } from './PartyError';

describe('PartyError', () => {
  it.each([
    [PartyErrorCodes.NOT_FOUND, 404],
    [PartyErrorCodes.INVITE_NOT_FOUND, 404],
    [PartyErrorCodes.USER_NOT_FOUND, 404],
    [PartyErrorCodes.CLAIM_NOT_FOUND, 404],
    // Not listed in the module: a validation error
    [PartyErrorCodes.NAME_INVALID, 400],
    [PartyErrorCodes.ALREADY_MEMBER, 400],
  ])('%s responde %i', (code, status) => {
    expect(errorToHttp(new PartyError(code))).toEqual({ status, body: { error: code } });
  });

  it('identifica a classe do erro', () => {
    const error = new PartyError(PartyErrorCodes.NOT_FOUND);
    expect(error.name).toBe('PartyError');
    expect(error.message).toBe(PartyErrorCodes.NOT_FOUND);
  });
});
