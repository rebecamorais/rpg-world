'use server';

import { getLocale } from 'next-intl/server';

import { getApi } from '@api';

import { signUpSchema } from '@backend/contexts/users/interfaces/users.schemas';
import {
  AUTH_EMAIL_MIN_DURATION_MS,
  withMinimumDuration,
} from '@backend/shared/application/minimum-duration';
import { verifyHuman } from '@backend/shared/infrastructure/services/verify-human';

import { errorCode } from '@shared/http/error-response';
import { INVALID_REQUEST } from '@shared/http/validation';

import type { ActionResponse } from '../action-response';
import { emailConfirmUrl } from './email-confirm-url';

export async function signUpAction(formData: FormData): Promise<ActionResponse> {
  const input = signUpSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
    turnstileToken: formData.get('turnstile-token') ?? '',
  });

  if (!input.success) {
    return { success: false, error: INVALID_REQUEST };
  }

  const { email, password, turnstileToken } = input.data;

  const securityError = await verifyHuman(turnstileToken);
  if (securityError) {
    return { success: false, error: securityError };
  }

  try {
    const api = await getApi();
    const locale = await getLocale();
    const confirmUrl = emailConfirmUrl(locale);
    await withMinimumDuration(AUTH_EMAIL_MIN_DURATION_MS, () =>
      api.authApi.signUp(email, password, confirmUrl, locale),
    );
    return { success: true };
  } catch (error: unknown) {
    return { success: false, error: errorCode(error, { action: 'signUpAction' }) };
  }
}
