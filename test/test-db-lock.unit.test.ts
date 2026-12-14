import { execFileSync } from 'child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { acquireTestDbLock, sharedLockDir, testDbLockPath, testStackPort } from './test-db-lock';

const PORT = 54421;
const DB = `http://127.0.0.1:${PORT}`;

describe('trava do banco de teste', () => {
  let dir: string;
  const alive = new Set<number>();
  const options = (pid: number) => ({
    dir,
    pid,
    isAlive: (p: number) => alive.has(p),
    testPort: PORT,
  });
  const lockFile = () => testDbLockPath(PORT, dir);

  beforeEach(() => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'test-db-lock-'));
    alive.clear();
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('a segunda execução não começa e diz quem usa o banco e o que fazer', () => {
    alive.add(100);
    acquireTestDbLock(DB, 'integration', options(100));

    expect(() => acquireTestDbLock(DB, 'e2e', options(200))).toThrow(
      /in use by the integration tests: process 100.*\n.*Wait for that run to finish.*If process 100 is not a test run.*delete /s,
    );
  });

  it('liberada, a próxima execução pega o banco', () => {
    alive.add(100);
    const release = acquireTestDbLock(DB, 'integration', options(100));
    release();

    expect(existsSync(lockFile())).toBe(false);
    expect(() => acquireTestDbLock(DB, 'e2e', options(200))).not.toThrow();
  });

  it('localhost, 127.0.0.1 e ::1 são o mesmo banco: uma trava só', () => {
    alive.add(100);
    acquireTestDbLock(`http://localhost:${PORT}`, 'integration', options(100));

    for (const alias of [DB, `http://[::1]:${PORT}`, `http://0.0.0.0:${PORT}/rest/v1`]) {
      expect(() => acquireTestDbLock(alias, 'e2e', options(200)), alias).toThrow(/process 100/);
    }
    expect(readdirSync(dir)).toEqual([path.basename(lockFile())]);
  });

  it.each([
    ['o banco de desenvolvimento (local, outra porta)', 'http://127.0.0.1:54321'],
    ['um banco remoto', 'https://abc.supabase.co'],
    ['um endereço que finge ser local', `http://localhost.example.com:${PORT}`],
    ['endereço vazio', ''],
  ])('recusa %s antes de tocar em qualquer coisa', (_, url) => {
    expect(() => acquireTestDbLock(url, 'e2e', options(200))).toThrow(
      /not the local test stack|no valid test database URL/,
    );
    expect(readdirSync(dir)).toEqual([]);
  });

  it('trava de um processo que morreu: não é tomada; a execução para e diz que arquivo apagar', () => {
    acquireTestDbLock(DB, 'integration', options(100)); // 100 is not alive
    const before = readFileSync(lockFile(), 'utf-8');

    expect(() => acquireTestDbLock(DB, 'e2e', options(200))).toThrow(
      new RegExp(
        `process 100 .*which no longer runs.*\\n.*nothing was truncated.*delete ${lockFile()}`,
        's',
      ),
    );
    expect(readFileSync(lockFile(), 'utf-8')).toBe(before);
  });

  it('apagada à mão, a próxima execução pega o banco', () => {
    acquireTestDbLock(DB, 'integration', options(100));
    rmSync(lockFile());

    acquireTestDbLock(DB, 'e2e', options(200));
    expect(JSON.parse(readFileSync(lockFile(), 'utf-8'))).toMatchObject({ pid: 200, suite: 'e2e' });
  });

  it('trava ilegível (arquivo estragado): não é tomada', () => {
    writeFileSync(lockFile(), '{not json');

    expect(() => acquireTestDbLock(DB, 'e2e', options(200))).toThrow(/can no longer be read/);
    expect(readFileSync(lockFile(), 'utf-8')).toBe('{not json');
  });

  it('a liberação de uma execução antiga não apaga a trava de quem veio depois', () => {
    const old = acquireTestDbLock(DB, 'integration', options(100));
    rmSync(lockFile()); // deleted by hand, as the message says
    alive.add(200);
    acquireTestDbLock(DB, 'e2e', options(200));

    old();
    expect(() => acquireTestDbLock(DB, 'integration', options(300))).toThrow(/process 200/);
  });

  // One process, one after another: proves the refusal path; real concurrency is checked with
  // separate processes (PR evidence), since link() is the atomic step
  it('vinte tentativas seguidas: só a primeira fica com a trava', () => {
    for (let pid = 1; pid <= 20; pid++) alive.add(pid);
    const results = Array.from({ length: 20 }, (_, i) => {
      try {
        acquireTestDbLock(DB, 'integration', options(i + 1));
        return 'held';
      } catch {
        return 'refused';
      }
    });

    expect(results.filter((r) => r === 'held')).toHaveLength(1);
    expect(readdirSync(dir)).toEqual([path.basename(lockFile())]);
  });

  it('a porta vem da config do stack de teste', () => {
    expect(testStackPort()).toBe(PORT);
  });

  it('config que não dá para ler: para dizendo de onde rodar', () => {
    expect(() => testStackPort(path.join(dir, 'missing.toml'))).toThrow(/repository root/);
  });

  it('a pasta padrão é a pasta git que as worktrees dividem, não a temporária do sistema', () => {
    const common = execFileSync('git', ['rev-parse', '--git-common-dir'], { encoding: 'utf-8' });
    expect(sharedLockDir()).toBe(path.resolve(common.trim()));
  });

  it('a recusa não repete credenciais do endereço', () => {
    expect(() =>
      acquireTestDbLock('http://user:secret@127.0.0.1:54321', 'e2e', options(1)),
    ).toThrow(expect.objectContaining({ message: expect.not.stringContaining('secret') }));
  });
});
