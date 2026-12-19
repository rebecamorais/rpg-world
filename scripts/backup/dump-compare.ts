/**
 * Compares two databases through what dump.sh and managed-catalog.sql print of them. A hosted project
 * runs another version of Supabase than the local stack, so only what our migrations and our data own
 * counts as a failure; the rest comes back apart, to be reported.
 */

export interface Comparison {
  /** How many things were compared */
  compared: number;
  /** What differs and is ours */
  problems: string[];
  /** What differs and belongs to Supabase */
  platform: string[];
}

/** SQL statements, without splitting inside a string, a quoted name or a function body. */
function statements(sql: string): string[] {
  const tokens =
    /(\$\w*\$)[\s\S]*?\1|'(?:[^']|'')*'|"(?:[^"]|"")*"|--[^\n]*|^\\[^\n]*|;|[^;'"$\\-]+|[\s\S]/gm;
  const found: string[] = [];
  let current = '';
  for (const [token] of sql.matchAll(tokens)) {
    if (token.startsWith('--') || /^\\(un)?restrict/.test(token)) continue;
    current += token;
    if (token !== ';') continue;
    found.push(current.trim());
    current = '';
  }
  if (current.trim()) found.push(current.trim());
  return found;
}

function difference(source: string[], target: string[]) {
  const inSource = new Set(source);
  const inTarget = new Set(target);
  return {
    missing: [...inSource].filter((item) => !inTarget.has(item)),
    extra: [...inTarget].filter((item) => !inSource.has(item)),
  };
}

const APP_NAMES = /"(?:public|private)"\."[^"]+"/g;
const PLATFORM_STATEMENT =
  /^(SET|RESET|SELECT|(CREATE|ALTER) (EXTENSION|PUBLICATION|EVENT TRIGGER)|COMMENT ON (EXTENSION|SCHEMA|EVENT TRIGGER))\b/;
const APP_ROLES = /"(anon|authenticated|service_role)"|\bPUBLIC\b/;

/** schema.sql of both. A new project may bring objects of its own (an event trigger, for example). */
export function compareSchema(source: string, target: string): Comparison {
  const before = statements(source);
  const owned = new Set(source.match(APP_NAMES));
  const isOurs = (statement: string) => {
    const names = statement.match(APP_NAMES);
    // A new policy or right on one of our tables is ours; an object that came with the project is not
    if (names) return names.some((name) => owned.has(name));
    if (PLATFORM_STATEMENT.test(statement)) return false;
    return !/^(GRANT|ALTER DEFAULT PRIVILEGES)\b/.test(statement) || APP_ROLES.test(statement);
  };

  const { missing, extra } = difference(before, statements(target));
  const label = (what: string) => (statement: string) => `${what}: ${statement.split('\n')[0]}`;
  return {
    compared: before.filter(isOurs).length,
    problems: [
      ...missing.filter(isOurs).map(label('missing')),
      ...extra.filter(isOurs).map(label('extra')),
    ],
    platform: [...missing, ...extra].filter((s) => !isOurs(s)).map(label('platform')),
  };
}

/** The name of what a line of managed-catalog.sql is about: never its content. */
function catalogName(line: string): string {
  const kind = line.slice(0, line.indexOf(' '));
  const name = /\b(?:auth|storage|realtime)\.[a-z0-9_.]+/.exec(line)?.[0] ?? 'other';
  return `${kind} ${name}`;
}

/** managed-catalog.sql of both: our triggers and policies inside auth, storage and realtime. */
export function compareManaged(source: string, target: string): Comparison {
  const lines = (text: string) => text.split('\n').filter(Boolean);
  const policyTable = (line: string) => /^policy \(([a-z]+,[a-z0-9_]+),/.exec(line)?.[1];
  const before = lines(source);
  const ourTables = new Set(before.map(policyTable).filter(Boolean));
  const isOurs = (line: string) =>
    /^trigger .* EXECUTE FUNCTION (public|private)\./.test(line) ||
    // Any policy on these tables opens them a little more, whoever made it
    ourTables.has(policyTable(line));

  const { missing, extra } = difference(before, lines(target));
  const differs = [...missing, ...extra];
  return {
    compared: before.filter(isOurs).length,
    problems: [
      ...missing.filter(isOurs).map((line) => `missing: ${line}`),
      ...extra.filter(isOurs).map((line) => `extra: ${line}`),
    ],
    platform: [...new Set(differs.filter((line) => !isOurs(line)).map(catalogName))].sort(),
  };
}

type Row = Record<string, string>;

/** The rows of every COPY block, by table, and the sequences. */
function parseData(sql: string) {
  const tables = new Map<string, Row[]>();
  const sequences: string[] = [];
  let open: { columns: string[]; rows: Row[] } | null = null;
  for (const line of sql.split('\n')) {
    if (open) {
      const values = line.split('\t');
      if (line === '\\.') open = null;
      else open.rows.push(Object.fromEntries(open.columns.map((name, i) => [name, values[i]])));
      continue;
    }
    const header = /^COPY "(\w+)"\."(\w+)" \((.+)\) FROM stdin;$/.exec(line);
    if (header) {
      open = { columns: header[3].split(', ').map((name) => name.replaceAll('"', '')), rows: [] };
      tables.set(`${header[1]}.${header[2]}`, open.rows);
    } else if (line.includes('setval(')) sequences.push(line);
  }
  return { tables, sequences };
}

/**
 * Every row of the tables `matches` picks, in any order, looking only at the columns the source has:
 * the Auth of a hosted project may be newer.
 */
function compareRows(source: string, target: string, matches: RegExp): Comparison {
  const before = parseData(source);
  const after = parseData(target);
  const problems: string[] = [];
  let compared = 0;
  const names = new Set([...before.tables.keys(), ...after.tables.keys()]);
  for (const table of [...names].filter((name) => matches.test(name)).sort()) {
    const rows = before.tables.get(table) ?? [];
    const others = after.tables.get(table) ?? [];
    const columns = Object.keys(rows[0] ?? {});
    const asText = (row: Row) => columns.map((name) => row[name]).join('\t');
    compared += rows.length;
    const same =
      rows.length === others.length &&
      rows.map(asText).sort().join('\n') === others.map(asText).sort().join('\n');
    // Only the table's name: the rows are people's data
    if (!same) problems.push(`rows of ${table} differ`);
  }
  const { missing } = difference(before.sequences, after.sequences);
  return {
    compared,
    problems: [...problems, ...missing.map(() => 'a sequence differs')],
    platform: [],
  };
}

/** data.sql of both: everything in our schemas, and people's accounts. */
export const compareData = (source: string, target: string) =>
  compareRows(source, target, /^(public|private)\.|^auth\.(users|identities)$/);

/** history.sql of both, which must also list exactly the migrations of the repository. */
export function compareHistory(source: string, target: string, files: string[]): Comparison {
  const table = 'supabase_migrations.schema_migrations';
  const result = compareRows(source, target, /^supabase_migrations\.schema_migrations$/);
  const versions = (parseData(target).tables.get(table) ?? []).map(({ version }) => version);
  const expected = files.map((name) => name.split('_')[0]);
  if (versions.sort().join() !== expected.sort().join()) {
    result.problems.push('the history does not list the migrations of the repository');
  }
  return result;
}

/** roles.sql of both. Our migrations set nothing on a role, so a difference is only worth a note. */
export function compareRoles(source: string, target: string): Comparison {
  const { missing, extra } = difference(statements(source), statements(target));
  return { compared: 0, problems: [], platform: [...missing, ...extra] };
}
