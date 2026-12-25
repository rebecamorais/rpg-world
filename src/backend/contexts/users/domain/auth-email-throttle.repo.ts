/** The sign-in e-mails the forms send, each with its own interval. */
export type AuthEmailKind = 'magiclink' | 'signup' | 'recovery';

export interface AuthEmailThrottleRepo {
  /**
   * Takes the next e-mail of this kind for the account of `email`. False when one went out too
   * recently, and also when the e-mail has no account: either way nothing is sent. Atomic.
   */
  claim(email: string, kind: AuthEmailKind): Promise<boolean>;

  /** Gives back a claim whose e-mail did not go out, so the next request can send. */
  release(email: string, kind: AuthEmailKind): Promise<void>;
}

/**
 * Runs what sends a claimed e-mail. When it throws, the e-mail is taken as not sent: the claim is
 * given back, so trying again is not answered with silence for the rest of the interval, and the
 * error goes on. (A provider that accepted the e-mail and lost only its answer makes the retry send
 * a second one; that is the price of not leaving the person without any.)
 * A release that fails is only logged, by its code and without the address: the claim then just
 * runs out, as it did before there was a release.
 */
export async function sendOrRelease(
  throttle: AuthEmailThrottleRepo,
  email: string,
  kind: AuthEmailKind,
  send: () => Promise<void>,
): Promise<void> {
  try {
    await send();
  } catch (error) {
    try {
      await throttle.release(email, kind);
    } catch (releaseError) {
      const { code, name } = releaseError as Error & { code?: string };
      console.error('Failed to release the auth e-mail slot:', code ?? name);
    }
    throw error;
  }
}
