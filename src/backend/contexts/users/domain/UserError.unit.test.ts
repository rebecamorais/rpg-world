import { describe, expect, it } from 'vitest';

import { errorToHttp } from '@shared/http/error-response';

import { UserError, UserErrorCodes } from './UserError';

describe('UserError', () => {
  it.each([
    [UserErrorCodes.AUTH_USER_NOT_FOUND, 404],
    [UserErrorCodes.AUTH_RATE_LIMITED, 429],
    [UserErrorCodes.SIGNIN_TOO_MANY_ATTEMPTS, 429],
    [UserErrorCodes.DELETION_TOO_SOON, 429],
    [UserErrorCodes.DELETION_TOO_MANY_ATTEMPTS, 429],
    // Not listed in the module: a validation error
    [UserErrorCodes.AUTH_LINK_EXPIRED, 400],
    [UserErrorCodes.SIGNIN_INVALID_CREDENTIALS, 400],
  ])('%s responde %i', (code, status) => {
    expect(errorToHttp(new UserError(code))).toEqual({ status, body: { error: code } });
  });

  it('identifica a classe do erro', () => {
    const error = new UserError(UserErrorCodes.AUTH_LINK_EXPIRED);
    expect(error.name).toBe('UserError');
    expect(error.message).toBe(UserErrorCodes.AUTH_LINK_EXPIRED);
  });
});
