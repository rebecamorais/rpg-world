import { execFileSync } from 'child_process';
import { linkSync, readFileSync, rmSync, writeFileSync } from 'fs';
import path from 'path';

/**
 * The integration and e2e suites both start by truncating every table of the local test stack
 * (`database/db-test`), and their tests clean up as they go. Two runs at once, from two terminals,
 * two worktrees or two agents, wipe each other's data and fail at random (13/12: 7 integration
 * failures that a run alone didn't have). This lock lets one destructive run use the test database
 * at a time and tells the second one who holds it, instead of letting both run and lie.
 *
 * It fails closed: whenever it can't tell that the database is free (a lock left by a process that
 * died, a lock it can't read), it refuses and says which file to delete. Nothing is taken over
 * automatically, so two runs never both hold it.
 */
interface TestDbLockOwner {
  pid: number;
  suite: string;
  cwd: string;
  startedAt: string;
}

interface Options {
  /** Where the lock files live (default: the repository's shared git folder); tests replace it. */
  dir?: string;
  /** Whether a process still runs; tests replace it. */
  isAlive?: (pid: number) => boolean;
  pid?: number;
  now?: () => Date;
  /** The test stack's API port, from its config; tests replace it. */
  testPort?: number;
}

/** Every way this machine's loopback is written: all of them are the same database. */
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]', '::1', '0.0.0.0']);

const TEST_STACK_CONFIG = path.join('database', 'db-test', 'supabase', 'config.toml');

/**
 * The folder every worktree of this repository shares (`git rev-parse --git-common-dir`). Not the
 * OS temp folder: that one follows TMPDIR, which differs between shells and sandboxes, and two runs
 * that see different folders would both truncate. Fails closed outside a git checkout.
 */
export function sharedLockDir(): string {
  try {
    return path.resolve(
      execFileSync('git', ['rev-parse', '--git-common-dir'], {
        encoding: 'utf-8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim(),
    );
  } catch {
    throw new Error(
      'The test suites keep their database lock in the git folder, and none was found: run them ' +
        'from a git checkout of the repository.',
    );
  }
}

/** The API port the test stack's config gives (`[api] port`): the only database the suites may truncate. */
export function testStackPort(configFile = path.resolve(TEST_STACK_CONFIG)): number {
  let config: string;
  try {
    config = readFileSync(configFile, 'utf-8');
  } catch {
    throw new Error(
      `Cannot read ${configFile}: run the test suites from the repository root (npm run …).`,
    );
  }
  const api = /^\[api\]\s*$([\s\S]*?)^\[/m.exec(config)?.[1] ?? '';
  const port = /^port\s*=\s*(\d+)\s*$/m.exec(api)?.[1];
  if (!port) throw new Error(`No [api] port in ${configFile}`);
  return Number(port);
}

/**
 * The database a suite may truncate, or an error that says why not: it has to be this machine's
 * loopback, on the test stack's port. Development (54321) is local too, so local alone isn't enough.
 */
function assertTestDatabase(databaseUrl: string, suite: string, testPort: number): number {
  let url: URL;
  try {
    url = new URL(databaseUrl);
  } catch {
    throw new Error(`The ${suite} tests got no valid test database URL.`);
  }
  const port = Number(url.port || (url.protocol === 'https:' ? 443 : 80));
  if (!LOOPBACK.has(url.hostname) || port !== testPort) {
    throw new Error(
      `The ${suite} tests truncate every table, and ${url.host} is not the local test stack ` +
        `(this machine, port ${testPort}, database/db-test). They never run against another database.`,
    );
  }
  return port;
}

/** One lock per test database, named by its port: localhost, 127.0.0.1 and ::1 share it. */
export function testDbLockPath(port: number, dir = sharedLockDir()): string {
  return path.join(dir, `rpg-world-test-db-${port}.lock`);
}

function processIsAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM: it runs, under another user
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

function readText(file: string): string | null {
  try {
    return readFileSync(file, 'utf-8');
  } catch {
    return null;
  }
}

function parseOwner(text: string | null): TestDbLockOwner | null {
  try {
    const owner = text === null ? null : (JSON.parse(text) as TestDbLockOwner);
    return owner && typeof owner.pid === 'number' ? owner : null;
  } catch {
    return null;
  }
}

function refusal(file: string, holder: TestDbLockOwner | null, alive: boolean, host: string) {
  if (holder && alive) {
    return (
      `The local test database (${host}) is in use by the ${holder.suite} tests: process ` +
      `${holder.pid}, started ${holder.startedAt}, in ${holder.cwd}.\n` +
      "Two runs at once truncate each other's data, so this one did not start. Wait for that run " +
      `to finish and run again. If process ${holder.pid} is not a test run (its number was reused ` +
      `after the run died), no run holds the database: delete ${file} and run again.`
    );
  }
  const who = holder
    ? `process ${holder.pid} (${holder.suite}, started ${holder.startedAt}, in ${holder.cwd}), which no longer runs`
    : 'a run whose lock file can no longer be read';
  return (
    `The local test database (${host}) is still locked by ${who}.\n` +
    'This run did not start, so nothing was truncated. If no test run is going on, delete ' +
    `${file} and run again.`
  );
}

/**
 * Takes the test database for this run, or throws a message that says who has it and what to do.
 * Refuses any database but the local test stack. Returns the release, which also runs when the
 * process exits (success, failure, Ctrl-C). A run that is killed outright leaves its lock behind;
 * the next run then stops and names the file to delete.
 */
export function acquireTestDbLock(
  databaseUrl: string,
  suite: string,
  {
    dir,
    isAlive = processIsAlive,
    pid = process.pid,
    now = () => new Date(),
    testPort,
  }: Options = {},
): () => void {
  const port = assertTestDatabase(databaseUrl, suite, testPort ?? testStackPort());
  const file = testDbLockPath(port, dir ?? sharedLockDir());
  const owner: TestDbLockOwner = { pid, suite, cwd: process.cwd(), startedAt: now().toISOString() };
  const ownerText = JSON.stringify(owner);

  // Written whole to a file of our own, then linked in: the link either lands or fails (one
  // winner), and nobody ever reads a half-written lock
  const draft = `${file}.${pid}.${Date.now()}`;
  writeFileSync(draft, ownerText);
  try {
    linkSync(draft, file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    const holder = parseOwner(readText(file));
    throw new Error(
      refusal(file, holder, holder !== null && isAlive(holder.pid), `localhost:${port}`),
    );
  } finally {
    rmSync(draft, { force: true });
  }

  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    process.off('exit', release);
    // Only our own lock: never one somebody else created after deleting ours by hand
    if (readText(file) === ownerText) rmSync(file, { force: true });
  };
  process.on('exit', release);
  return release;
}
