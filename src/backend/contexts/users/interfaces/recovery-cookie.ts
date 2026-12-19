import { RECOVERY_PROOF_TTL_MS } from '../domain/recovery-proof';

/** Carries the proof of a verified recovery link from the confirm route to the new-password step. */
export const RECOVERY_COOKIE = 'rpgworld-recovery';

/**
 * httpOnly: no script reads it. Lax, not Strict: the link is opened from a mail app, a cross-site
 * navigation, and Strict would hold the cookie back on the page it redirects to. The proof is
 * worth nothing without the session it is bound to, and the new password goes in a POST.
 */
export const recoveryCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  maxAge: RECOVERY_PROOF_TTL_MS / 1000,
};
