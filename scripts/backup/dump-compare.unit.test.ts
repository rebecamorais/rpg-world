import { describe, expect, it } from 'vitest';

import {
  compareData,
  compareHistory,
  compareManaged,
  compareRoles,
  compareSchema,
} from './dump-compare';

const TABLE = 'CREATE TABLE IF NOT EXISTS "public"."characters" (\n    "id" "uuid"\n);';
const FUNCTION =
  'CREATE OR REPLACE FUNCTION "public"."f"() RETURNS "text"\n    AS $$ SELECT 1; SELECT \'it\'\'s\'; $$;';
const POLICY = 'CREATE POLICY "own" ON "public"."characters" USING (("name" = \'a;b\'::"text"));';
const schema = (...extra: string[]) =>
  ['SET row_security = off;', TABLE, FUNCTION, POLICY, ...extra].join('\n\n\n');

describe('compareSchema', () => {
  it('iguais, em qualquer ordem e com espaços diferentes entre os comandos', () => {
    const target = [POLICY, FUNCTION, TABLE].join('\n');
    expect(compareSchema(schema(), target)).toEqual({
      compared: 3,
      problems: [],
      platform: ['platform: SET row_security = off;'],
    });
  });

  it.each([
    ['uma política some', schema().replace(POLICY, ''), ['missing: CREATE POLICY']],
    [
      'o corpo de uma função muda',
      schema().replace('SELECT 1;', 'SELECT 2;'),
      ['missing: CREATE OR REPLACE FUNCTION', 'extra: CREATE OR REPLACE FUNCTION'],
    ],
    [
      'a tabela ganha uma política',
      schema('CREATE POLICY "open" ON "public"."characters" USING (true);'),
      ['extra: CREATE POLICY "open"'],
    ],
    [
      'anon ganha um direito que as migrations tiraram',
      schema('GRANT ALL ON TABLE "public"."characters" TO "anon";'),
      ['extra: GRANT ALL ON TABLE'],
    ],
    [
      'anon volta a ter as permissões padrão',
      schema(
        'ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";',
      ),
      ['extra: ALTER DEFAULT PRIVILEGES'],
    ],
  ])('falha quando %s', (_, target, expected) => {
    const { problems } = compareSchema(schema(), target);
    expect(problems).toHaveLength(expected.length);
    expected.forEach((start, i) => expect(problems[i].startsWith(start)).toBe(true));
  });

  it('o que já vem com o projeto novo é só informação', () => {
    const { problems, platform } = compareSchema(
      schema('CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";'),
      schema(
        'CREATE OR REPLACE FUNCTION "public"."rls_auto_enable"() RETURNS "event_trigger" AS $$ $$;',
        'GRANT ALL ON FUNCTION "public"."rls_auto_enable"() TO "anon";',
        'CREATE EVENT TRIGGER "ensure_rls" ON "ddl_command_end";',
      ),
    );
    expect(problems).toEqual([]);
    expect(platform).toHaveLength(4);
  });
});

describe('compareManaged', () => {
  const ours = [
    'policy (storage,objects,avatar_insert_own,PERMISSIVE,{authenticated},INSERT,,true)',
    'trigger CREATE TRIGGER t AFTER INSERT ON auth.users EXECUTE FUNCTION public.handle_new_user() enabled=O',
  ];
  const internal = 'relation auth.users kind=r rls=t acl={x}';
  const catalog = (...lines: string[]) => lines.join('\n');

  it.each([
    ['uma política some', [ours[1]]],
    ['o gatilho chega desligado', [ours[0], ours[1].replace('enabled=O', 'enabled=D')]],
    [
      'sobra uma política numa tabela que usamos',
      [...ours, 'policy (storage,objects,anyone,PERMISSIVE,{public},ALL,true,true)'],
    ],
  ])('falha quando %s', (_, target) => {
    expect(
      compareManaged(catalog(...ours, internal), catalog(...target, internal)).problems,
    ).not.toEqual([]);
  });

  it('uma versão diferente do Supabase é só informação, e sai só o nome', () => {
    const target = catalog(
      ...ours,
      internal.replace('{x}', '{y}'),
      'function a text storage.search acl={z}',
      'policy (auth,new_table,theirs,PERMISSIVE,{public},SELECT,true,)',
    );
    expect(compareManaged(catalog(...ours, internal), target)).toEqual({
      compared: 2,
      problems: [],
      platform: ['function storage.search', 'policy other', 'relation auth.users'],
    });
  });
});

describe('compareData', () => {
  const copy = (table: string, columns: string, ...rows: string[]) =>
    `COPY ${table} (${columns}) FROM stdin;\n${rows.map((row) => `${row}\n`).join('')}\\.\n`;
  const profile = (...rows: string[]) => copy('"public"."profile"', '"id", "name"', ...rows);
  const before = profile('1\tAna', '2\tBia') + copy('"auth"."users"', '"id", "email"', '1\ta@b.c');

  it('aceita outra ordem, e colunas que só o Auth mais novo tem', () => {
    const after =
      profile('2\tBia', '1\tAna') +
      copy('"auth"."users"', '"id", "is_new", "email"', '1\tf\ta@b.c') +
      copy('"auth"."audit_log_entries"', '"id"', '9');
    expect(compareData(before, after)).toEqual({ compared: 3, problems: [], platform: [] });
  });

  it.each([
    ['uma linha muda', before.replace('Bia', 'Bea'), 'public.profile'],
    ['uma linha some', before.replace('2\tBia\n', ''), 'public.profile'],
    ['uma linha aparece', `${before}${copy('"public"."parties"', '"id"', '7')}`, 'public.parties'],
    ['a conta muda', before.replace('a@b.c', 'x@b.c'), 'auth.users'],
  ])('falha quando %s, sem mostrar os dados', (_, after, table) => {
    expect(compareData(before, after).problems).toEqual([`rows of ${table} differ`]);
  });

  it('falha quando uma sequência não volta', () => {
    const sequence = `SELECT pg_catalog.setval('"auth"."refresh_tokens_id_seq"', 3, true);\n`;
    expect(compareData(before + sequence, before).problems).toEqual(['a sequence differs']);
  });
});

describe('compareHistory', () => {
  const history = (...versions: string[]) =>
    `COPY "supabase_migrations"."schema_migrations" ("version", "name") FROM stdin;\n${versions
      .map((version) => `${version}\tx\n`)
      .join('')}\\.\n`;

  it('passa com as migrations do repositório, e falha se faltar uma nos dois bancos', () => {
    const both = history('1', '2');
    expect(compareHistory(both, both, ['1_x.sql', '2_x.sql']).problems).toEqual([]);
    expect(compareHistory(both, both, ['1_x.sql', '2_x.sql', '3_x.sql']).problems).toHaveLength(1);
    expect(compareHistory(both, history('1'), ['1_x.sql', '2_x.sql']).problems).toHaveLength(2);
  });
});

describe('compareRoles', () => {
  it('só informa', () => {
    const { problems, platform } = compareRoles('ALTER ROLE "anon" SET a TO 1;', '');
    expect({ problems, differences: platform.length }).toEqual({ problems: [], differences: 1 });
  });
});
