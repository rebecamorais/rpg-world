import { createHash } from 'node:crypto';
import 'server-only';

import { reportUnexpected } from '@shared/http/error-response';

import { LeakedPasswordService } from '../../domain/leaked-password.service';

const RANGE_URL = 'https://api.pwnedpasswords.com/range/';
const PREFIX_LENGTH = 5;
// It answers in 0.2 to 0.7 s from São Paulo (29/12/2026): room for a slow day, without holding the
// form for long
const TIMEOUT_MS = 3000;

/**
 * Pwned Passwords, the free list of Have I Been Pwned (https://haveibeenpwned.com/API/v3). Only
 * the first 5 characters of the password's SHA-1 are sent; the answer has every leaked hash that
 * starts with them, and the comparison happens here. The password never leaves the server.
 *
 * Supabase's own leaked password protection does the same, but only on its Pro plan.
 */
export class PwnedPasswordsService implements LeakedPasswordService {
  /**
   * Without an answer the password passes: an outage there can't stop sign-ups here. It alerts, or
   * a lasting failure would leave the check off without anyone knowing.
   */
  async isLeaked(password: string): Promise<boolean> {
    // SHA-1 is what the list is keyed by, not how the password is stored (Supabase uses bcrypt)
    const hash = createHash('sha1').update(password).digest('hex').toUpperCase();
    const suffix = hash.slice(PREFIX_LENGTH);

    try {
      const response = await fetch(`${RANGE_URL}${hash.slice(0, PREFIX_LENGTH)}`, {
        // Fills every answer to a similar size, so its length doesn't tell which prefix was asked
        headers: { 'Add-Padding': 'true' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) return this.unavailable(`HTTP ${response.status}`);

      return (await response.text()).split('\n').some((line) => {
        const [leakedSuffix, count] = line.trim().split(':');
        // The padding lines are made-up hashes with a count of 0
        return leakedSuffix === suffix && Number(count) > 0;
      });
    } catch (error) {
      // Only the name: the message may carry the URL, with the start of the hash
      return this.unavailable((error as Error).name);
    }
  }

  private unavailable(reason: string): false {
    reportUnexpected(new Error(`Leaked password check unavailable: ${reason}`), {
      action: 'leakedPasswordCheck',
    });
    return false;
  }
}
