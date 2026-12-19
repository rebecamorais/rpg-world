/**
 * Decides whether a project may receive the hosted rehearsal, from its addresses and keys alone. What
 * only the project can tell (is it empty?) is asked right after, by rehearse-hosted.sh.
 * No message here may repeat an address, a project ref or a key.
 */

export interface TargetInput {
  /** NEW_DB_URL */
  dbUrl: string;
  /** SUPABASE_URL */
  apiUrl: string;
  /** The project's address, given apart from SUPABASE_URL */
  typedAddress: string;
  serviceKey: string;
  publicKey: string;
  /** Projects this computer already knows: production, or one in use */
  knownRefs: string[];
  /** Our own test of the script, against a disposable stack on this computer */
  localStandIn: boolean;
}

/** The only target the stand-in mode takes: lib.sh's disposable stack, never the dev or test one. */
const STAND_IN = {
  dbUrl: 'postgresql://postgres:postgres@127.0.0.1:58432/postgres',
  apiUrl: 'http://127.0.0.1:58421',
  typedAddress: '127.0.0.1:58421',
};

const API_URL = /^https:\/\/([a-z0-9]{20})\.supabase\.co\/?$/;
// Strict on purpose: libpq also takes several hosts, and a `?host=` that overrides the one we read
const DB_URL = /^postgres(?:ql)?:\/\/([^:@/?#\s]+):([^@/\s]+)@([a-z0-9.-]+)(?::(\d+))?\/postgres$/;

type KeyKind = { role: 'public' | 'service'; ref?: unknown };

function keyKind(key: string): KeyKind | null {
  if (/^sb_publishable_[\w-]+$/.test(key)) return { role: 'public' };
  if (/^sb_secret_[\w-]+$/.test(key)) return { role: 'service' };
  try {
    const claims = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString());
    if (claims.role === 'anon') return { role: 'public', ref: claims.ref };
    if (claims.role === 'service_role') return { role: 'service', ref: claims.ref };
  } catch {
    // Not a key of either format
  }
  return null;
}

/** Why this target is refused, or null when the rehearsal may look at it. */
export function refusal(input: TargetInput): string | null {
  const service = keyKind(input.serviceKey);
  const publicKey = keyKind(input.publicKey);
  if (service?.role !== 'service') {
    return 'SUPABASE_SERVICE_ROLE_KEY is not a service_role (or sb_secret_) key';
  }
  if (publicKey?.role !== 'public') {
    return 'SUPABASE_ANON_KEY is not an anon (or sb_publishable_) key';
  }

  if (input.localStandIn) {
    const exact =
      input.dbUrl === STAND_IN.dbUrl &&
      input.apiUrl === STAND_IN.apiUrl &&
      input.typedAddress === STAND_IN.typedAddress;
    return exact ? null : 'the stand-in mode only takes the disposable stack of the self-test';
  }

  const ref = API_URL.exec(input.apiUrl)?.[1];
  if (!ref) return 'SUPABASE_URL must be https://<project ref>.supabase.co';
  if (input.typedAddress !== `${ref}.supabase.co`) {
    return 'the address given in the command is not the one in SUPABASE_URL';
  }

  const db = DB_URL.exec(input.dbUrl);
  if (!db) {
    return 'NEW_DB_URL must be the connection string of the panel, ending in /postgres (nothing after it)';
  }
  const [, user, password, host, port = '5432'] = db;
  // What the panel leaves for the password: [YOUR-PASSWORD], [YOUR-DATABASE-PASSWORD]
  if (/^\[.*\]$/.test(password)) return 'NEW_DB_URL still has a placeholder for the password';
  const direct = host === `db.${ref}.supabase.co` && user === 'postgres';
  const pooler = /^[a-z0-9-]+\.pooler\.supabase\.com$/.test(host) && user === `postgres.${ref}`;
  if (!direct && !pooler) return 'NEW_DB_URL and SUPABASE_URL are not of the same project';
  if (port !== '5432') {
    return 'NEW_DB_URL is the transaction pooler: use the Session pooler (port 5432)';
  }

  if ([service, publicKey].some((key) => 'ref' in key && key.ref !== ref)) {
    return 'one of the keys is of another project';
  }
  if (input.knownRefs.includes(ref)) {
    return 'this computer already uses this project (production, or the one the Supabase CLI is linked to)';
  }
  return null;
}

/** The project ref in a file the Supabase CLI writes on `link` (a JSON since v3, plain text before). */
export function linkedRef(content: string): string | null {
  return /(?:"ref"\s*:\s*"|^)([a-z0-9]{20})(?:"|\s*$)/.exec(content)?.[1] ?? null;
}

/**
 * The project ref in the NEXT_PUBLIC_SUPABASE_URL lines of an .env file, and nothing else of it: the
 * rest of the file is never kept, so it can't reach a message.
 */
export function envFileRefs(content: string): string[] {
  const refs: string[] = [];
  for (const line of content.split('\n')) {
    const ref =
      /^\s*(?:export\s+)?NEXT_PUBLIC_SUPABASE_URL\s*=\s*["']?https:\/\/([a-z0-9]{20})\.supabase\.co/.exec(
        line,
      )?.[1];
    if (ref) refs.push(ref);
  }
  return refs;
}

const SECRET_SHAPES = [
  /postgres(?:ql)?:\/\/\S+/g,
  /\beyJ[\w-]+\.[\w-]+\.[\w-]*/g,
  /\bsb_(?:secret|publishable)_[\w-]+/g,
  /\b[\w.-]+\.supabase\.(?:co|com)\b/g,
  /[^\s@"'<>()=]+@[\w-]+(?:\.[\w-]+)+/g,
];

/** Hides the target's addresses, ref, password and keys, and anything shaped like one. */
export function redact(text: string, { dbUrl, apiUrl, serviceKey, publicKey }: TargetInput) {
  const password = DB_URL.exec(dbUrl)?.[2] ?? '';
  const ref = API_URL.exec(apiUrl)?.[1] ?? '';
  let decoded = password;
  try {
    decoded = decodeURIComponent(password);
  } catch {
    // Not percent-encoded: it is already as it was typed
  }
  const own = [dbUrl, apiUrl, apiUrl.replace(/^https?:\/\//, ''), serviceKey, publicKey];
  // The stand-in's password is the word "postgres", which every message has
  const secrets = [...own, password, decoded, ref].filter((s) => s !== '' && s !== 'postgres');
  // The longest first: a short one inside it would leave the rest behind
  secrets.sort((a, b) => b.length - a.length);

  let safe = text;
  for (const secret of secrets) safe = safe.replaceAll(secret, '<hidden>');
  for (const shape of SECRET_SHAPES) safe = safe.replace(shape, '<hidden>');
  return safe;
}
