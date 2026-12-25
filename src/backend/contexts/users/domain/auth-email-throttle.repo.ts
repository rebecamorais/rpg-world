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
 * Runs what sends a claimed e-mail. When it throws, nothing went out: the claim is given back, so
 * trying again is not answered with silence for the rest of the interval, and the error goes on.
 * A release that fails is only logged (the claim then just runs out), without the address.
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
      console.error('Failed to release the auth e-mail slot:', (releaseError as Error).name);
    }
    throw error;
  }
}
