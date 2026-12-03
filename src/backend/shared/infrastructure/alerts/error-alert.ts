import 'server-only';

/**
 * Production error alerts posted to a private Discord channel (#302). Without
 * DISCORD_ALERTS_WEBHOOK_URL (local, tests, preview) nothing is sent.
 *
 * Nothing personal goes out: no e-mail, no user id, no request body, no query string. The concrete
 * path only keeps its fixed segments, and the message goes through `redact`.
 */

export interface ErrorAlert {
  /** Where the error was caught: Next's onRequestError, an API route's 500, or a cron job. */
  source: 'request' | 'api' | 'cron';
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
const SEND_TIMEOUT_MS = 3000;

const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;
const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
// JWTs, then API keys and hashes: long runs of token characters with a digit somewhere (so long
// snake_case words like duplicate_key_value_violates stay readable)
const JWT = /\beyJ[\w-]+\.[\w-]+(\.[\w-]+)?/g;
const TOKEN = /\b(?=[\w-]*\d)[\w-]{24,}\b/g;
const LONG_NUMBER = /\b\d{5,}\b/g;

/** Strips e-mails, ids, tokens and long numbers out of free text. */
export function redact(text: string): string {
  return text
    .replace(EMAIL, '<email>')
    .replace(UUID, '<id>')
    .replace(JWT, '<token>')
    .replace(TOKEN, '<token>')
    .replace(LONG_NUMBER, '<n>');
}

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
    return { errorName: err.name, message: err.message, ...(digest ? { digest } : {}) };
  }
  return { errorName: 'NonError', message: String(err), ...(digest ? { digest } : {}) };
}

const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max)}…` : text);

const routeOf = (alert: ErrorAlert) =>
  alert.routePath ?? (alert.path ? safePath(alert.path) : 'unknown');

const SOURCE_LABEL: Record<ErrorAlert['source'], string> = {
  request: 'Erro no servidor',
  api: 'Erro na API',
  cron: 'Cron falhou',
};

/** Discord webhook body for one alert. */
export function formatErrorAlert(alert: ErrorAlert) {
  const fields = [
    { name: 'Rota', value: `\`${cut(routeOf(alert), 200)}\``, inline: true },
    ...(alert.method ? [{ name: 'Método', value: alert.method, inline: true }] : []),
    ...(alert.routeType ? [{ name: 'Tipo', value: alert.routeType, inline: true }] : []),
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
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

interface RateLimiterOptions {
  windowMs: number;
  /** Cap on all alerts in one window, so a storm of different errors can't flood the channel. */
  maxPerWindow: number;
  now?: () => number;
}

/**
 * In-memory limiter: the same key passes once per window, and at most `maxPerWindow` keys pass
 * per window. Each serverless instance keeps its own window, so a busy deploy with several
 * instances can send the same error once per instance.
 */
export function createRateLimiter({ windowMs, maxPerWindow, now = Date.now }: RateLimiterOptions) {
  let windowStart = -Infinity;
  const seen = new Set<string>();

  return {
    allow(key: string): boolean {
      const t = now();
      if (t - windowStart > windowMs) {
        windowStart = t;
        seen.clear();
      }
      if (seen.has(key) || seen.size >= maxPerWindow) return false;
      seen.add(key);
      return true;
    },
  };
}

interface AlerterOptions {
  webhookUrl?: () => string | undefined;
  fetch?: typeof fetch;
  limiter?: ReturnType<typeof createRateLimiter>;
}

const envWebhook = () => process.env.DISCORD_ALERTS_WEBHOOK_URL?.trim() || undefined;

/**
 * Builds the sender. The returned function never throws and gives up after a short timeout, so
 * an alert can't break or hold up the request that failed.
 */
export function createErrorAlerter({
  webhookUrl = envWebhook,
  fetch: doFetch = (...args) => fetch(...args),
  limiter = createRateLimiter({ windowMs: 60_000, maxPerWindow: 10 }),
}: AlerterOptions = {}) {
  return async function sendErrorAlert(alert: ErrorAlert): Promise<void> {
    try {
      const url = webhookUrl();
      if (!url) return;

      const key = [routeOf(alert), alert.errorName, redact(alert.message)].join('|');
      if (!limiter.allow(key)) return;

      const response = await doFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
        body: JSON.stringify(formatErrorAlert(alert)),
      });
      if (!response.ok) {
        console.error(`Error alert: Discord webhook answered ${response.status}`);
      }
    } catch (err) {
      console.error('Error alert could not be sent:', err);
    }
  };
}

/** Process-wide sender, reading DISCORD_ALERTS_WEBHOOK_URL on each call. */
const sendErrorAlert = createErrorAlerter();

/** Shortcut: alert about a thrown value with where it happened. Never throws. */
export function reportError(
  err: unknown,
  where: Omit<ErrorAlert, 'errorName' | 'message' | 'digest'>,
): Promise<void> {
  return sendErrorAlert({ ...where, ...describeError(err) });
}
