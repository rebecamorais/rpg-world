import { cookies } from 'next/headers';

import { getApi } from '@api';

import {
  RECOVERY_COOKIE,
  recoveryCookieOptions,
} from '@backend/contexts/users/interfaces/recovery-cookie';
import { resetPasswordSchema } from '@backend/contexts/users/interfaces/users.schemas';
import { siteUrl } from '@backend/shared/infrastructure/helpers/site-url';

import { withHandler } from '@shared/http/route-handler';

/**
 * New password after a recovery link. The proof is the httpOnly cookie the confirm route set for
 * that link; the use case checks it against the current session and refuses anything else, so an
 * ordinary signed-in session (which has no current password to show here) can't use this route.
 */
export const POST = withHandler(
  async ({ req, body }) => {
    const { authApi } = await getApi();
    const result = await authApi.resetPassword(
      { proof: req.cookies.get(RECOVERY_COOKIE)?.value, newPassword: body.newPassword },
      // The notice's "it wasn't me" link; the proxy picks the language
      `${siteUrl()}/forgot-password`,
    );

    // Done with: the new password is set, the proof must not open the step again
    (await cookies()).set(RECOVERY_COOKIE, '', { ...recoveryCookieOptions, maxAge: 0 });
    return result;
  },
  { body: resetPasswordSchema },
);
