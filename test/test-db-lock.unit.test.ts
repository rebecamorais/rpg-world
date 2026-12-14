import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { acquireTestDbLock, testDbLockPath } from './test-db-lock';

const DB = 'http://127.0.0.1:54421';

describe('trava do banco de teste', () => {
  let dir: string;
  const alive = new Set<number>();
  const options = (pid: number) => ({ dir, pid, isAlive: (p: number) => alive.has(p) });

  beforeEach(() => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'test-db-lock-'));
    alive.clear();
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('a segunda execução não começa e diz quem usa o banco e o que fazer', () => {
    alive.add(100);
    acquireTestDbLock(DB, 'integration', options(100));

    expect(() => acquireTestDbLock(DB, 'e2e', options(200))).toThrow(
      /in use by the integration tests: process 100.*\n.*Wait for that run to finish, or stop it \(kill 100\)/s,
    );
  });

  it('liberada, a próxima execução pega o banco', () => {
    alive.add(100);
    const release = acquireTestDbLock(DB, 'integration', options(100));
    release();

    expect(() => acquireTestDbLock(DB, 'e2e', options(200))).not.toThrow();
  });

  it('trava de um processo que morreu (morto, travou) é tomada', () => {
    acquireTestDbLock(DB, 'integration', options(100)); // 100 is not alive

    acquireTestDbLock(DB, 'e2e', options(200));
    expect(JSON.parse(readFileSync(testDbLockPath(DB, dir), 'utf-8'))).toMatchObject({
      pid: 200,
      suite: 'e2e',
    });
  });

  it('outra execução toma a trava velha no meio: esta não a apaga, e para dizendo quem tem', () => {
    acquireTestDbLock(DB, 'integration', options(100)); // 100 is gone
    const file = testDbLockPath(DB, dir);
    const fresh = JSON.stringify({ pid: 300, suite: 'e2e', cwd: '/x', startedAt: 'now' });
    alive.add(300);
    // Right after this run reads the old lock, another one replaces it
    const isAlive = (p: number) => {
      if (p === 100) writeFileSync(file, fresh);
      return alive.has(p);
    };

    expect(() => acquireTestDbLock(DB, 'integration', { dir, pid: 200, isAlive })).toThrow(
      /process 300/,
    );
    expect(readFileSync(file, 'utf-8')).toBe(fresh);
    expect(readdirSync(dir)).toEqual([path.basename(file)]);
  });

  it('trava ilegível (arquivo estragado) é tomada', () => {
    writeFileSync(testDbLockPath(DB, dir), '{not json');

    expect(() => acquireTestDbLock(DB, 'e2e', options(200))).not.toThrow();
  });

  it('a liberação de uma execução antiga não apaga a trava de quem a tomou', () => {
    const stale = acquireTestDbLock(DB, 'integration', options(100));
    alive.add(200);
    acquireTestDbLock(DB, 'e2e', options(200));

    stale();
    expect(() => acquireTestDbLock(DB, 'integration', options(300))).toThrow(/process 200/);
  });

  it('cada endereço de banco tem a sua trava', () => {
    alive.add(100);
    acquireTestDbLock(DB, 'integration', options(100));

    expect(() => acquireTestDbLock('http://127.0.0.1:59999', 'e2e', options(200))).not.toThrow();
  });

  it('recusa um banco que não é desta máquina', () => {
    expect(() => acquireTestDbLock('https://abc.supabase.co', 'integration', options(100))).toThrow(
      /not a local database/,
    );
    expect(existsSync(testDbLockPath('https://abc.supabase.co', dir))).toBe(false);
  });

  it('não deixa arquivo de rascunho para trás', () => {
    alive.add(100);
    acquireTestDbLock(DB, 'integration', options(100));
    expect(() => acquireTestDbLock(DB, 'e2e', options(200))).toThrow();

    expect(readdirSync(dir)).toEqual([path.basename(testDbLockPath(DB, dir))]);
  });
});
