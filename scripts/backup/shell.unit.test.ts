import { spawnSync } from 'node:child_process';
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
