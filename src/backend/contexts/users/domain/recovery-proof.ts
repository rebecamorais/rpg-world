import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';

/** How long the proof of a recovery link opens the "new password" step. */
export const RECOVERY_PROOF_TTL_MS = 15 * 60 * 1000;

// Fixed label: the key only ever signs recovery proofs, whatever else the secret is used for.
const KEY_LABEL = 'rpgworld/auth/recovery-proof/v1';
const MIN_SECRET = 16;

const hmac = (key: Uint8Array, body: string) => createHmac('sha256', key).update(body).digest();

/**
 * What a verified recovery link leaves behind: a signed, short-lived value bound to the account
 * and to the session that link opened. Supabase's own session can't say it (a magic link or a
 * sign-up link opens an identical one: the token's `amr` is `otp` for all of them), so the confirm
 * route, which knows the link's type, hands the browser this proof, and the new-password step
 * asks for it. Nothing is stored: it expires, and it is bound to the
 * account's state when issued, which the password change itself moves on, so it works once.
 */
export class RecoveryProofs {
  private readonly key: Uint8Array;

  /**
   * `secret` is a server secret the deployment already requires (the service role key); the key
   * signing the proofs is derived from it with HKDF, so no new variable is needed and the secret
   * itself never signs anything.
   */
  constructor(
    secret: string | undefined,
    private readonly now: () => number = Date.now,
  ) {
    if (!secret || secret.length < MIN_SECRET) {
      throw new Error('Recovery proofs need a server secret of 16+ characters');
    }
    this.key = new Uint8Array(hkdfSync('sha256', secret, '', KEY_LABEL, 32));
  }

  private sign(userId: string, sessionId: string, version: string, exp: number): string {
    // JSON, not a delimiter: no value can run into the next one
    return hmac(this.key, JSON.stringify([KEY_LABEL, userId, sessionId, version, exp])).toString(
      'base64url',
    );
  }

  /**
   * The proof for the session `sessionId` of `userId`, valid for RECOVERY_PROOF_TTL_MS. `version`
   * is the account's state when issued (its `updated_at`): changing the password changes it, so
   * the proof stops working once it was used.
   */
  issue(userId: string, sessionId: string, version: string): string {
    const exp = this.now() + RECOVERY_PROOF_TTL_MS;
    return `${exp}.${this.sign(userId, sessionId, version, exp)}`;
  }

  /**
   * The same proof moved to the account's new state, with the ORIGINAL expiry (it never extends
   * the window). For an answer that changes the state without changing the password (the same-
   * password check signs in, which touches the account). Null unless `proof` is valid for the old
   * state.
   */
  renew(
    proof: string | undefined,
    userId: string,
    sessionId: string,
    version: string,
    newVersion: string,
  ): { proof: string; maxAgeSeconds: number } | null {
    if (!this.verify(proof, userId, sessionId, version)) return null;
    const exp = Number(proof!.split('.')[0]);
    return {
      proof: `${exp}.${this.sign(userId, sessionId, newVersion, exp)}`,
      maxAgeSeconds: Math.max(1, Math.ceil((exp - this.now()) / 1000)),
    };
  }

  /** Whether `proof` was issued here for exactly this account, session and account state, and hasn't expired. */
  verify(proof: string | undefined, userId: string, sessionId: string, version: string): boolean {
    if (!proof || proof.length > 200) return false;
    const [expText, mac, ...rest] = proof.split('.');
    if (!expText || !mac || rest.length > 0 || !/^\d{1,16}$/.test(expText)) return false;

    const exp = Number(expText);
    const expected = Buffer.from(this.sign(userId, sessionId, version, exp));
    const given = Buffer.from(mac);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return false;
    return exp > this.now();
  }
}
