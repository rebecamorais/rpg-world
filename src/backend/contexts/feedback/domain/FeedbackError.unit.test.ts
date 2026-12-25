import { describe, expect, it } from 'vitest';

import { errorToHttp } from '@shared/http/error-response';

import { FeedbackError, FeedbackErrorCodes } from './FeedbackError';

describe('FeedbackError', () => {
  it.each([[FeedbackErrorCodes.INVALID_EMAIL], [FeedbackErrorCodes.MESSAGE_TOO_SHORT]])(
    '%s responde 400',
    (code) => {
      expect(errorToHttp(new FeedbackError(code))).toEqual({ status: 400, body: { error: code } });
    },
  );

  it('identifica a classe do erro', () => {
    const error = new FeedbackError(FeedbackErrorCodes.INVALID_EMAIL);
    expect(error.name).toBe('FeedbackError');
    expect(error.message).toBe(FeedbackErrorCodes.INVALID_EMAIL);
  });
});
