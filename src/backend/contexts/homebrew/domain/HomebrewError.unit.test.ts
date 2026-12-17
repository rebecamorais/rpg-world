import { describe, expect, it } from 'vitest';

import { errorToHttp } from '@shared/http/error-response';

import { HomebrewError, HomebrewErrorCodes } from './HomebrewError';

describe('HomebrewError', () => {
  it.each([
    // Not there and someone else's answer the same, so nothing leaks
    [HomebrewErrorCodes.NOT_FOUND, 404],
    [HomebrewErrorCodes.DUPLICATE_NAME, 409],
    [HomebrewErrorCodes.LIMIT_REACHED, 409],
    [HomebrewErrorCodes.STALE, 409],
    [HomebrewErrorCodes.ARMOR_CATEGORY, 400],
  ])('%s responde %i', (code, status) => {
    expect(errorToHttp(new HomebrewError(code))).toEqual({ status, body: { error: code } });
  });

  it('identifica a classe do erro', () => {
    const error = new HomebrewError(HomebrewErrorCodes.STALE);
    expect(error.name).toBe('HomebrewError');
    expect(error.message).toBe(HomebrewErrorCodes.STALE);
  });
});
