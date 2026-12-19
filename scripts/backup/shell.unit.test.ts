import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const folder = import.meta.dirname;

describe('capture (lib.sh)', () => {
  const capture = (body: string) =>
    spawnSync(
      'bash',
      [
        '-c',
        `set -euo pipefail; source "${join(folder, 'lib.sh')}"; work="$(mktemp -d)"
         trap 'rm -rf "$work"' EXIT
         step() { ${body}; }
         status=0; capture step || status=$?
         printf '%s|%s|%s' "$status" "$(cat "$work/out")" "$(cat "$work/err")"`,
      ],
      { encoding: 'utf8' },
    ).stdout;

  it('a resposta não leva o que o Docker escreve ao baixar a imagem', () => {
    expect(capture('echo "Pulling from supabase/postgres" >&2; echo 0')).toBe(
      '0|0|Pulling from supabase/postgres',
    );
  });

  it('devolve o código da falha e guarda a mensagem', () => {
    expect(capture('echo "password authentication failed" >&2; return 3')).toBe(
      '3||password authentication failed',
    );
  });
});

describe('run_limited e end_step (lib.sh)', () => {
  // The step's own child dies on TERM; the grandchild ignores it and must not outlive the step
  const STEP = `bash -c '(trap "" TERM; exec sleep 60) & echo $! >"$work/pid"; sleep 60'`;
  // A killed process may still show for a moment: wait for it to go, 5 s at most
  const GONE = `pid="$(cat "$work/pid")"
    for _ in {1..50}; do
      state="$(ps -o stat= -p "$pid" || true)"
      [[ -z "$state" || "$state" == Z* ]] && break
      sleep 0.1
    done
    [[ -z "$state" || "$state" == Z* ]] && left=no || { left=yes; kill -KILL "$pid"; }`;
  const run = (body: string) =>
    spawnSync(
      'bash',
      [
        '-c',
        `set -euo pipefail; source "${join(folder, 'lib.sh')}"; export work="$(mktemp -d)"
         trap 'rm -rf "$work"' EXIT
         ${body}`,
      ],
      { encoding: 'utf8', timeout: 30_000 },
    );

  it('sem tempo, nada do passo continua, nem o que ignora TERM', () => {
    const { stdout } = run(`status=0; run_limited 1 ${STEP} || status=$?
      ${GONE}
      printf '%s|%s|%s' "$status" "$left" "$step"`);
    expect(stdout).toBe('124|no|');
  });

  it('com Ctrl-C ou TERM, end_step encerra o passo inteiro', () => {
    // As in rehearse-hosted.sh: the signal exits, and the EXIT trap ends the step
    const { stdout } =
      run(`trap 'status=$?; end_step; ${GONE}; printf "%s|%s" "$status" "$left"; rm -rf "$work"' EXIT
      trap 'exit 130' TERM
      (for _ in {1..200}; do [ -s "$work/pid" ] && exec kill -TERM $$; sleep 0.05; done) &
      run_limited 30 ${STEP}
      echo "the step ended by itself"`);
    expect(stdout).toBe('130|no');
  });

  it('um sinal que chega antes de o passo ter número sai com 130 e não deixa nada do passo', () => {
    // The TERM arrives right after run_limited starts holding signals, before step=$!. end_step then
    // runs while the step may not be timeout yet: it must end it at once, not at its 5 s limit
    const { stdout, status } = run(`trap() {
        builtin trap "$@"
        [ "$1" != 'stopping=130' ] || kill -TERM $$
      }
      trap 'status=$?; group="$step"; started=$SECONDS; end_step
        took=$((SECONDS - started))
        for _ in {1..50}; do pgrep -g "$group" >/dev/null || break; sleep 0.1; done
        pgrep -g "$group" >/dev/null && left=yes || left=no
        printf "%s|%s|%s" "$status" "$left" "$took"; rm -rf "$work"' EXIT
      trap 'exit 130' TERM
      run_limited 5 ${STEP}
      echo "the step ended by itself"`);
    // Status, anything left of the step, the seconds end_step took; printed once, by this shell only
    expect({ stdout, status }).toEqual({
      stdout: expect.stringMatching(/^130\|no\|[0-2]$/),
      status: 130,
    });
  });

  it('um TERM para o grupo inteiro (um job cancelado) não roda a limpeza também no passo', () => {
    // setsid: this shell leads its own group, as a script run by a CI job or by `timeout` does. The
    // TERM goes to the whole group while the step is being forked: a subshell that is still bash then
    // must not run the caller's EXIT trap (in rehearse-hosted.sh, finish would run twice at once)
    const { stdout, status } = spawnSync(
      'setsid',
      [
        'bash',
        '-c',
        `set -euo pipefail; source "${join(folder, 'lib.sh')}"; export work="$(mktemp -d)"
         trap() {
           builtin trap "$@"
           [ "$1" != 'stopping=130' ] || { kill -TERM -- -$$ & }
         }
         trap 'status=$?; group="$step"; end_step
           for _ in {1..50}; do pgrep -g "\${group:-0}" >/dev/null 2>&1 || break; sleep 0.1; done
           pgrep -g "\${group:-0}" >/dev/null 2>&1 && left=yes || left=no
           printf "%s|%s;" "$status" "$left"; rm -rf "$work"' EXIT
         trap 'exit 130' TERM
         run_limited 5 ${STEP}
         echo "the step ended by itself"`,
      ],
      { encoding: 'utf8', timeout: 30_000 },
    );
    // Printed once, by this shell only, and nothing of the step left
    expect({ stdout, status }).toEqual({ stdout: '130|no;', status: 130 });
  });

  it('devolve os sinais como estavam, mesmo o que quem chama não tratava', () => {
    // Without INT and TERM back to default, a later TERM would only set stopping and be lost
    const { stdout, status, signal } = run(`trap 'exit 7' INT
      run_limited 5 true
      [ "$(trap -p INT)" = "trap -- 'exit 7' SIGINT" ] || echo "INT changed"
      kill -TERM $$
      echo "TERM was lost"`);
    expect({ stdout, status, signal }).toEqual({ stdout: '', status: null, signal: 'SIGTERM' });
  });
});

describe('drop-empty-copies.awk', () => {
  const run = (input: string) =>
    spawnSync('awk', ['-f', join(folder, 'drop-empty-copies.awk')], { input, encoding: 'utf8' });
  const empty = 'COPY "auth"."new" ("id") FROM stdin;\n\\.\n';
  // The second row is text that looks like a header
  const full = 'COPY "public"."a" ("id") FROM stdin;\n1\nCOPY x FROM stdin;\n\\.\n';

  it('tira só os blocos sem linhas', () => {
    const { stdout, status } = run(`SET a = 1;\n${empty}${full}${empty}SELECT 1;\n`);
    expect({ stdout, status }).toEqual({ stdout: `SET a = 1;\n${full}SELECT 1;\n`, status: 0 });
  });

  it.each([
    ['logo depois do cabeçalho', 'COPY "public"."a" ("id") FROM stdin;\n'],
    ['no meio das linhas', 'COPY "public"."a" ("id") FROM stdin;\n1\n'],
  ])('falha com um arquivo cortado %s', (_, input) => {
    expect(run(full + input).status).toBe(1);
  });
});

// Run by a git hook, the folder would look like part of a repository: no GIT_* in what dump.sh sees
const withoutGit = (env: NodeJS.ProcessEnv): NodeJS.ProcessEnv =>
  Object.fromEntries(
    Object.entries(env).filter(([key]) => !key.startsWith('GIT_')),
  ) as NodeJS.ProcessEnv;

describe('dump.sh', () => {
  it('a senha vai pelo ambiente, não pelos argumentos que o ps mostra', () => {
    const bin = mkdtempSync(join(tmpdir(), 'dump-stub-'));
    const out = join(bin, 'out');
    // npx records what it was given and writes the file asked with -f; docker answers the last query
    writeFileSync(
      join(bin, 'npx'),
      `#!/usr/bin/env bash
printf '%s\\n' "$*" >>"${bin}/args"
printf '%s\\n' "\${PGPASSWORD-unset}" >>"${bin}/env"
while [ $# -gt 0 ]; do [ "$1" = -f ] && { echo "-- dump" >"$2"; }; shift; done`,
      { mode: 0o755 },
    );
    writeFileSync(join(bin, 'docker'), '#!/usr/bin/env bash\necho "CREATE TRIGGER t"\n', {
      mode: 0o755,
    });
    try {
      const { status, stderr } = spawnSync('bash', [join(folder, 'dump.sh'), out], {
        encoding: 'utf8',
        env: {
          ...withoutGit(process.env),
          PATH: `${bin}:${process.env.PATH}`,
          // %40 and %2F are decoded for PGPASSWORD; the URL keeps no password
          DB_URL: 'postgresql://postgres.abc:p%40ss%2Fw0rd@db.example.test:5432/postgres',
        },
      });
      expect({ status, stderr }).toEqual({ status: 0, stderr: '' });
      const args = readFileSync(join(bin, 'args'), 'utf8');
      expect(args).not.toMatch(/p%40ss|p@ss|w0rd/);
      expect(args).toContain('postgresql://postgres.abc@db.example.test:5432/postgres');
      expect(new Set(readFileSync(join(bin, 'env'), 'utf8').trim().split('\n'))).toEqual(
        new Set(['p@ss/w0rd']),
      );
    } finally {
      rmSync(bin, { recursive: true, force: true });
    }
  });
});

describe('run_psql (lib.sh)', () => {
  it('a senha vai pelo ambiente do docker, não pelos argumentos', () => {
    const bin = mkdtempSync(join(tmpdir(), 'psql-stub-'));
    writeFileSync(
      join(bin, 'docker'),
      `#!/usr/bin/env bash
printf '%s\\n' "$*" >"${bin}/args"
printf '%s|%s\\n' "\${PSQL_URL-unset}" "\${PGPASSWORD-unset}" >"${bin}/env"`,
      { mode: 0o755 },
    );
    try {
      const { status } = spawnSync(
        'bash',
        [
          '-c',
          `set -euo pipefail; source "${join(folder, 'lib.sh')}"
           PSQL_URL='postgresql://postgres.abc:p%40ss%2Fw0rd@db.example.test:5432/postgres' run_psql /tmp --quiet`,
        ],
        {
          encoding: 'utf8',
          env: { ...withoutGit(process.env), PATH: `${bin}:${process.env.PATH}` },
        },
      );
      expect(status).toBe(0);
      expect(readFileSync(join(bin, 'args'), 'utf8')).not.toMatch(/p%40ss|p@ss|w0rd/);
      expect(readFileSync(join(bin, 'env'), 'utf8').trim()).toBe(
        'postgresql://postgres.abc@db.example.test:5432/postgres|p@ss/w0rd',
      );
    } finally {
      rmSync(bin, { recursive: true, force: true });
    }
  });
});

describe('confirm_target (lib.sh)', () => {
  const ref = 'abcdefghij0123456789';
  const confirm = (tty: string | null) => {
    const dir = mkdtempSync(join(tmpdir(), 'tty-'));
    const file = join(dir, 'tty');
    if (tty !== null) writeFileSync(file, tty);
    try {
      const { status, stderr } = spawnSync(
        'bash',
        [
          '-c',
          `set -euo pipefail; source "${join(folder, 'lib.sh')}"; confirm_target ${ref} "${file}"`,
        ],
        { encoding: 'utf8' },
      );
      return { status, stderr };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };

  it('passa com os 6 últimos caracteres do ref', () => {
    expect(confirm('456789\n').status).toBe(0);
  });

  it.each([['outra coisa\n'], ['\n'], [ref + '\n'], ['']])('recusa %j', (typed) => {
    const { status, stderr } = confirm(typed);
    expect(status).toBe(1);
    expect(stderr).toContain('nothing was sent');
    expect(stderr).not.toContain(ref);
  });

  it('sem terminal, recusa sem perguntar', () => {
    const { status, stderr } = confirm(null);
    expect(status).toBe(1);
    expect(stderr).toContain('run this from a terminal');
  });
});
