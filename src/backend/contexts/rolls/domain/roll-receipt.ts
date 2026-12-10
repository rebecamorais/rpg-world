import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

import { RollError, RollErrorCodes } from './RollError';

/** How long a hidden roll can be revealed (rolls design, R5). */
export const RECEIPT_TTL_MS = 12 * 60 * 60 * 1000;
const MIN_SECRET = 32;

interface ReceiptKey {
  kid: string;
  secret: string;
}

/** What the server signs about a hidden roll. */
export interface RolledHidden {
  rollId: string;
  actorId: string;
  partyId: string;
  characterId: string | null;
  /** The total as the screen shows it: the only number that can be revealed. */
  total: number;
}

const payloadSchema = z.strictObject({
  v: z.literal(1),
  kid: z.string(),
  visibility: z.literal('hidden'),
  rollId: z.string(),
  actorId: z.string(),
  partyId: z.string(),
  characterId: z.string().nullable(),
  total: z.number().int(),
  iat: z.number().int(),
  exp: z.number().int(),
});
export type ReceiptPayload = z.infer<typeof payloadSchema>;

/**
 * `ROLL_RECEIPT_KEYS`: `kid:secret,kid:secret`. The first signs, all verify. To rotate, put the new
 * one first, keep the old one for 12 hours, then remove it. Errors never repeat the value.
 */
export function parseReceiptKeys(text: string | undefined): ReceiptKey[] {
  if (!text?.trim()) return [];
  const keys = text.split(',').map((entry) => {
    const [kid, ...rest] = entry.trim().split(':');
    const secret = rest.join(':');
    if (!kid || secret.length < MIN_SECRET) {
      throw new Error(`ROLL_RECEIPT_KEYS needs kid:secret, the secret with ${MIN_SECRET}+ letters`);
    }
    return { kid, secret };
  });
  if (new Set(keys.map(({ kid }) => kid)).size !== keys.length) {
    throw new Error('ROLL_RECEIPT_KEYS has the same kid twice');
  }
  return keys;
}

const hmac = (secret: string, body: string) => createHmac('sha256', secret).update(body).digest();

const invalid = () => new RollError(RollErrorCodes.RECEIPT_INVALID);

function decode(body: string): unknown {
  try {
    return JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    throw invalid();
  }
}

/**
 * The signed proof of a hidden roll (rolls design, section 9): rolls are stored nowhere, so the GM
 * holds what was rolled and the server can still trust the total when it comes back to be revealed.
 * The GM sees everything inside it already; it is signed, not secret.
 */
export class RollReceipts {
  constructor(
    private readonly keys: readonly ReceiptKey[],
    private readonly now: () => number = Date.now,
    /** Told each time a hidden roll leaves without a receipt. */
    private readonly onKeyless: () => void = () => {},
  ) {}

  /** Null with no key configured: the roll stands, it just can't be revealed. */
  issue(rolled: RolledHidden): { token: string; until: number } | null {
    const [key] = this.keys;
    if (!key) {
      this.onKeyless();
      return null;
    }
    const iat = this.now();
    const exp = iat + RECEIPT_TTL_MS;
    const payload: ReceiptPayload = {
      v: 1,
      kid: key.kid,
      visibility: 'hidden',
      rollId: rolled.rollId,
      actorId: rolled.actorId,
      partyId: rolled.partyId,
      characterId: rolled.characterId,
      total: rolled.total,
      iat,
      exp,
    };
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    return { token: `${body}.${hmac(key.secret, body).toString('base64url')}`, until: exp };
  }

  /** What was signed, or a `RollError`: invalid (forged, unknown key, not a receipt) or expired. */
  read(token: string): ReceiptPayload {
    const [body, signature, ...more] = token.split('.');
    if (!body || !signature || more.length > 0) throw invalid();
    const unverified = decode(body);
    // Not trusted yet: the kid only says which key to check with
    const kid = (unverified as { kid?: unknown } | null)?.kid;
    const key = this.keys.find((known) => known.kid === kid);
    if (!key) throw invalid();
    const expected = hmac(key.secret, body);
    const given = Buffer.from(signature, 'base64url');
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw invalid();

    const payload = payloadSchema.safeParse(unverified);
    if (!payload.success) throw invalid();
    if (this.now() >= payload.data.exp) throw new RollError(RollErrorCodes.RECEIPT_EXPIRED);
    return payload.data;
  }
}
