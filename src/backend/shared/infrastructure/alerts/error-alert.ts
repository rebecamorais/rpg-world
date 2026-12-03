import 'server-only';

/**
 * Production error alerts posted to a private Discord channel (#302). Only sent when
 * DISCORD_ALERTS_WEBHOOK_URL is set and VERCEL_ENV is `production`: local, tests and previews
 * send nothing.
 *
 * Nothing personal goes out on purpose: no e-mail, no user id, no request body, no query string.
 * The concrete path only keeps its fixed segments, and the message goes through `redact`. That is
 * masking, not anonymisation: free text in an error message (a character name) can still pass.
 */

export interface ErrorAlert {
  /**
   * Where the error was caught: Next's onRequestError, an API route's 500, a Server Action that
   * answered with the generic error, or a cron job.
   */
  source: 'request' | 'api' | 'action' | 'cron';
  /** Concrete path; only its fixed segments are sent (see safePath). */
  path?: string;
  /** Route file path, e.g. /[locale]/characters/[id]: preferred over the concrete path. */
  routePath?: string;
  routeType?: string;
  method?: string;
  errorName: string;
  message: string;
  digest?: string;
}

const MAX_MESSAGE = 500;
// Anything longer is cut as soon as it comes in, so redaction and the dedupe key stay cheap even
// for a megabyte-long error message.
const MAX_INPUT = 2000;
const MAX_NAME = 200;
// Next awaits onRequestError before answering the 500, so a slow Discord must not hold it long
const SEND_TIMEOUT_MS = 1500;

// Every pattern below runs in linear time (bounded quantifiers, or a lookbehind so a run of token
// characters is only tried from its start): error text can be attacker-controlled.
const EMAIL = /[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63})+/g;
const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
// JWTs, then API keys and hashes: long runs of token characters with a digit somewhere (so long
// snake_case words like duplicate_key_value_violates stay readable)
const JWT = /(?<![\w-])eyJ[\w-]*\.[\w-]+(?:\.[\w-]+)?/g;
const TOKEN = /(?<![\w-])[\w-]{24,}/g;
const HAS_DIGIT = /\d/;
// Six digits or more: keeps SQLSTATE codes (23505) and ports readable
const LONG_NUMBER = /\b\d{6,}\b/g;

/** Strips e-mails, ids, tokens and long numbers out of free text. */
export function redact(text: string): string {
  return text
    .replace(EMAIL, '<email>')
    .replace(UUID, '<id>')
    .replace(JWT, '<token>')
    .replace(TOKEN, (run) => (HAS_DIGIT.test(run) ? '<token>' : run))
    .replace(LONG_NUMBER, '<n>');
}

const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max)}…` : text);

// A fixed segment: a lowercase word (characters, join) or a locale (pt)
const FIXED_SEGMENT = /^[a-z][a-z-]{0,23}$/;

/** Path without query string, with every segment that could carry an id or code replaced. */
export function safePath(path: string): string {
  const pathname = path.split(/[?#]/)[0];
  return pathname
    .split('/')
    .map((segment) => (segment === '' || FIXED_SEGMENT.test(segment) ? segment : ':param'))
    .join('/');
}

/** Name, message and digest of whatever was thrown. */
export function describeError(err: unknown): Pick<ErrorAlert, 'errorName' | 'message' | 'digest'> {
  const digest =
    typeof err === 'object' && err !== null && 'digest' in err && err.digest != null
      ? String(err.digest)
      : undefined;

  if (err instanceof Error) {
    return {
      errorName: cut(String(err.name), MAX_NAME),
      message: cut(String(err.message), MAX_INPUT),
      ...(digest ? { digest: cut(digest, MAX_NAME) } : {}),
    };
  }
  return {
    errorName: 'NonError',
    message: cut(String(err), MAX_INPUT),
    ...(digest ? { digest: cut(digest, MAX_NAME) } : {}),
  };
}

/** Every free-text field bounded, whoever built the alert. */
function bounded(alert: ErrorAlert): ErrorAlert {
  return {
    ...alert,
    path: alert.path === undefined ? undefined : cut(alert.path, MAX_INPUT),
    routePath: alert.routePath === undefined ? undefined : cut(alert.routePath, MAX_NAME),
    errorName: cut(alert.errorName, MAX_NAME),
    message: cut(alert.message, MAX_INPUT),
  };
}

const routeOf = (alert: ErrorAlert) =>
  alert.routePath ?? (alert.path ? safePath(alert.path) : 'unknown');

const SOURCE_LABEL: Record<ErrorAlert['source'], string> = {
  request: 'Erro no servidor',
  api: 'Erro na API',
  action: 'Erro numa ação',
  cron: 'Cron falhou',
};

/**
 * Discord webhook body for one alert. Every field stays far below Discord's limits (1024 per field
 * value, 4096 for the description, 256 for the title). `suppressed` counts the alerts the window
 * cap dropped since the last one that went out.
 */
export function formatErrorAlert(alert: ErrorAlert, suppressed = 0) {
  const fields = [
    { name: 'Rota', value: `\`${cut(routeOf(alert), 200)}\``, inline: true },
    ...(alert.method ? [{ name: 'Método', value: cut(alert.method, 16), inline: true }] : []),
    ...(alert.routeType ? [{ name: 'Tipo', value: cut(alert.routeType, 32), inline: true }] : []),
    ...(alert.digest
      ? [{ name: 'Digest', value: `\`${cut(alert.digest, 64)}\``, inline: true }]
      : []),
  ];

  return {
    // Error messages can echo user text: no @everyone or role pings
    allowed_mentions: { parse: [] as string[] },
    embeds: [
      {
        title: `🚨 ${SOURCE_LABEL[alert.source]}: ${cut(redact(alert.errorName), 80)}`,
        description: cut(redact(alert.message), MAX_MESSAGE),
        color: 0xed4245,
        fields,
        ...(suppressed > 0
          ? { footer: { text: `${suppressed} alertas suprimidos pelo limite antes deste` } }
          : {}),
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

interface RateLimiterOptions {
  /** The same key passes at most once per window. */
  windowMs: number;
  /** Cap on all alerts in one window, so a storm of different errors can't flood the channel. */
  maxPerWindow: number;
  /**
   * A key that keeps happening (seen again less than a window after its previous occurrence)
   * passes once per `repeatMs` instead of once per window, so a sustained outage doesn't post
   * every minute.
   */
  repeatMs: number;
  now?: () => number;
}

export interface Admission {
  /** Alerts the window cap dropped since the last admitted one. */
  suppressed: number;
  /** The alert didn't go out (Discord answered 429): let the key and the count through again. */
  cancel(): void;
}

// Keys forgotten at once past this size, so a stream of distinct errors can't grow memory forever
const MAX_KEYS = 1000;

/**
 * In-memory limiter. Each serverless instance keeps its own state, so a busy deploy with several
 * instances can send the same error once per instance.
 */
export function createRateLimiter({
  windowMs,
  maxPerWindow,
  repeatMs,
  now = Date.now,
}: RateLimiterOptions) {
  let windowStart = -Infinity;
  let sentInWindow = 0;
  let suppressed = 0;
  const keys = new Map<string, { lastSent: number; lastSeen: number }>();

  function startWindow(t: number) {
    windowStart = t;
    sentInWindow = 0;
    for (const [key, entry] of keys) {
      if (t - entry.lastSeen >= repeatMs) keys.delete(key);
    }
    if (keys.size > MAX_KEYS) keys.clear();
  }

  return {
    admit(key: string): Admission | undefined {
      const t = now();
      if (t - windowStart >= windowMs) startWindow(t);

      let entry = keys.get(key);
      const previousSeen = entry?.lastSeen ?? -Infinity;
      if (!entry) {
        // A burst of distinct errors inside one window must not grow the map without limit
        if (keys.size >= MAX_KEYS) keys.clear();
        entry = { lastSent: -Infinity, lastSeen: t };
        keys.set(key, entry);
      }
      entry.lastSeen = t;

      const sinceSent = t - entry.lastSent;
      const ongoing = t - previousSeen < windowMs;
      if (sinceSent < windowMs || (ongoing && sinceSent < repeatMs)) return undefined;

      if (sentInWindow >= maxPerWindow) {
        suppressed++;
        return undefined;
      }

      const admitted = entry;
      const previousSent = admitted.lastSent;
      const count = suppressed;
      sentInWindow++;
      suppressed = 0;
      admitted.lastSent = t;

      return {
        suppressed: count,
        cancel() {
          admitted.lastSent = previousSent;
          suppressed += count;
        },
      };
    },
    /** How many keys are tracked (for tests). */
    size: () => keys.size,
  };
}

interface AlerterOptions {
  webhookUrl?: () => string | undefined;
  fetch?: typeof fetch;
  limiter?: ReturnType<typeof createRateLimiter>;
}

// Production only: a preview deploy with the variable copied over must not post to the channel
const envWebhook = () =>
  process.env.VERCEL_ENV === 'production'
    ? process.env.DISCORD_ALERTS_WEBHOOK_URL?.trim() || undefined
    : undefined;

/**
 * Builds the sender. The returned function never throws and gives up after a short timeout, so
 * an alert can't break or hold up the request that failed.
 */
export function createErrorAlerter({
  webhookUrl = envWebhook,
  fetch: doFetch = (...args) => fetch(...args),
  limiter = createRateLimiter({ windowMs: 60_000, maxPerWindow: 10, repeatMs: 15 * 60_000 }),
}: AlerterOptions = {}) {
  return async function sendErrorAlert(input: ErrorAlert): Promise<void> {
    let admission: ReturnType<typeof limiter.admit>;
    try {
      const url = webhookUrl();
      if (!url) return;

      const alert = bounded(input);
      const key = [routeOf(alert), alert.errorName, redact(alert.message)].join('|');
      admission = limiter.admit(key);
      if (!admission) return;

      const response = await doFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
        body: JSON.stringify(formatErrorAlert(alert, admission.suppressed)),
      });
      // Not delivered (Discord's rate limit, an outage): the next occurrence may try again
      if (!response.ok) {
        admission.cancel();
        console.error(`Error alert: Discord webhook answered ${response.status}`);
      }
    } catch (err) {
      // A timeout may still have reached Discord: a rare duplicate beats 15 minutes of silence
      admission?.cancel();
      console.error('Error alert could not be sent:', err);
    }
  };
}

/** Process-wide sender, reading DISCORD_ALERTS_WEBHOOK_URL on each call. */
const sendErrorAlert = createErrorAlerter();

/** Shortcut: alert about a thrown value with where it happened. Never throws nor rejects. */
export async function reportError(
  err: unknown,
  where: Omit<ErrorAlert, 'errorName' | 'message' | 'digest'>,
): Promise<void> {
  try {
    await sendErrorAlert({ ...where, ...describeError(err) });
  } catch {
    // describeError can throw on a value whose toString throws; an alert never becomes an error
  }
}
