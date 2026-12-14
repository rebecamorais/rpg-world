import { linkSync, readFileSync, rmSync, writeFileSync } from 'fs';
import os from 'os';
import path from 'path';

/**
 * The integration and e2e suites both start by truncating every table of the local test stack
 * (`database/db-test`), and their tests clean up as they go. Two runs at once, from two terminals,
 * two worktrees or two agents, wipe each other's data and fail at random (13/12: 7 integration
 * failures that a run alone didn't have). This lock lets one destructive run use a test database at
 * a time and tells the second one who holds it, instead of letting both run and lie.
 */
export interface TestDbLockOwner {
  pid: number;
  suite: string;
  cwd: string;
  startedAt: string;
}

interface Options {
  /** Where the lock files live: one machine shares one folder, so every worktree sees the lock. */
  dir?: string;
  /** Whether a process still runs; tests replace it. */
  isAlive?: (pid: number) => boolean;
  pid?: number;
  now?: () => Date;
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

/** One lock per database address: the test stack's API (`localhost:54421`). */
export function testDbLockPath(databaseUrl: string, dir = os.tmpdir()): string {
  const { host } = new URL(databaseUrl);
  return path.join(dir, `rpg-world-test-db-${host.replace(/[^\w.-]/g, '_')}.lock`);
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
    return text === null ? null : (JSON.parse(text) as TestDbLockOwner);
  } catch {
    return null;
  }
}

/**
 * Takes the test database for this run, or throws a message that says who has it and what to do.
 * Refuses a database that isn't on this machine: truncating is only ever for the local test stack.
 * Returns the release, which also runs when the process exits; a lock left by a process that died
 * (killed, crashed) is taken over, because its owner no longer runs.
 */
export function acquireTestDbLock(
  databaseUrl: string,
  suite: string,
  {
    dir = os.tmpdir(),
    isAlive = processIsAlive,
    pid = process.pid,
    now = () => new Date(),
  }: Options = {},
): () => void {
  const { hostname } = new URL(databaseUrl);
  if (!LOCAL_HOSTS.has(hostname)) {
    throw new Error(
      `The ${suite} tests truncate every table, and ${databaseUrl} is not a local database. ` +
        'They only run against the local test stack (database/db-test).',
    );
  }

  const file = testDbLockPath(databaseUrl, dir);
  const owner: TestDbLockOwner = { pid, suite, cwd: process.cwd(), startedAt: now().toISOString() };
  const ownerText = JSON.stringify(owner);

  // Written whole to a file of our own, then linked in: the link either lands or fails, so nobody
  // ever reads a half-written lock
  const draft = `${file}.${pid}.${Date.now()}`;
  writeFileSync(draft, ownerText);
  try {
    for (let attempt = 0; ; attempt++) {
      try {
        linkSync(draft, file);
        break;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
        const raw = readText(file);
        const holder = parseOwner(raw);
        if (holder && holder.pid !== pid && isAlive(holder.pid)) {
          throw new Error(
            `The local test database (${new URL(databaseUrl).host}) is in use by the ${holder.suite} ` +
              `tests: process ${holder.pid}, started ${holder.startedAt}, in ${holder.cwd}.\n` +
              "Two runs at once truncate each other's data, so this one did not start. Wait for " +
              `that run to finish, or stop it (kill ${holder.pid}), and run again. If no such ` +
              `process exists, delete ${file}.`,
          );
        }
        if (attempt > 0) throw error;
        // Stale (its process is gone): removed only if it is still the lock just read
        if (raw !== null && readText(file) === raw) rmSync(file, { force: true });
      }
    }
  } finally {
    rmSync(draft, { force: true });
  }

  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    process.off('exit', release);
    // Only our own lock: never one another run took over after this one was declared stale
    if (readText(file) === ownerText) rmSync(file, { force: true });
  };
  process.on('exit', release);
  return release;
}
