import { describe, expect, it } from 'vitest';

import { errorToHttp } from '@shared/http/error-response';

import { CombatError, CombatErrorCodes } from './CombatError';

describe('CombatError', () => {
  it.each([
    [CombatErrorCodes.NOT_FOUND, 404],
    // Not listed in the module: a validation error
    [CombatErrorCodes.INVALID_CONDITION, 400],
    [CombatErrorCodes.INVALID_CHANGE, 400],
  ])('%s responde %i', (code, status) => {
    expect(errorToHttp(new CombatError(code))).toEqual({ status, body: { error: code } });
  });

  it('identifica a classe do erro', () => {
    const error = new CombatError(CombatErrorCodes.NOT_FOUND);
    expect(error.name).toBe('CombatError');
    expect(error.message).toBe(CombatErrorCodes.NOT_FOUND);
  });
});
