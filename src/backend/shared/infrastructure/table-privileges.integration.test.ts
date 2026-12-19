import { describe, expect, it } from 'vitest';

import { SupabaseFactory } from '@lib/supabase';

type AdminWithHold = {
  schema(name: 'test_helpers'): {
    rpc(
      fn: 'run_and_hold',
      args: { p_sql: string; p_seconds: number },
    ): PromiseLike<{ error: { message: string } | null }>;
  };
};

async function runAsAdmin(sql: string) {
  return (SupabaseFactory.createAdmin() as unknown as AdminWithHold)
    .schema('test_helpers')
    .rpc('run_and_hold', { p_sql: sql, p_seconds: 0 });
}

// The Data API only issues SELECT, INSERT, UPDATE and DELETE. The other table privileges
// (TRUNCATE ignores RLS) are never needed by the app for the API roles, so they must not be held.
// MAINTAIN only exists from Postgres 17, hence the version guard around it.
const FORBIDDEN_FOR_API_ROLES = `ARRAY['TRUNCATE', 'REFERENCES', 'TRIGGER']
  || CASE WHEN current_setting('server_version_num')::int >= 170000 THEN ARRAY['MAINTAIN'] ELSE ARRAY[]::text[] END`;

// Reads the catalog instead of a list of tables, so a table added later is covered by itself.
const FAIL_ON_EXTRA_PRIVILEGES = `
  DO $$
  DECLARE
    leaks text;
  BEGIN
    SELECT string_agg(c.relname || ' ' || r.rolname || ' ' || p, ', ' ORDER BY c.relname, r.rolname, p)
    INTO leaks
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    CROSS JOIN (VALUES ('anon'), ('authenticated')) AS r(rolname)
    CROSS JOIN LATERAL unnest(${FORBIDDEN_FOR_API_ROLES}) AS p
    WHERE n.nspname = 'public'
      AND c.relkind IN ('r', 'p', 'v', 'm')
      AND has_table_privilege(r.rolname, c.oid, p);

    IF leaks IS NOT NULL THEN
      RAISE EXCEPTION 'Privilegios extras: %', leaks;
    END IF;
  END $$;
`;

// anon reads nothing and writes nothing in public today (the catalog moved to content files).
const FAIL_ON_ANON_WRITE = `
  DO $$
  DECLARE
    leaks text;
  BEGIN
    SELECT string_agg(c.relname || ' ' || p, ', ' ORDER BY c.relname, p) INTO leaks
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    CROSS JOIN unnest(ARRAY['INSERT', 'UPDATE', 'DELETE']) AS p
    WHERE n.nspname = 'public'
      AND c.relkind IN ('r', 'p', 'v', 'm')
      AND has_table_privilege('anon', c.oid, p);

    IF leaks IS NOT NULL THEN
      RAISE EXCEPTION 'anon escreve: %', leaks;
    END IF;
  END $$;
`;

const FAIL_ON_TABLE_WITHOUT_RLS = `
  DO $$
  DECLARE
    missing text;
  BEGIN
    SELECT string_agg(c.relname, ', ' ORDER BY c.relname) INTO missing
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind IN ('r', 'p')
      AND NOT c.relrowsecurity;

    IF missing IS NOT NULL THEN
      RAISE EXCEPTION 'Tabelas sem RLS: %', missing;
    END IF;
  END $$;
`;

// A table created by a migration with no GRANT or REVOKE of its own must come out clean.
// Created and dropped inside one call: the probe never outlives it.
const FAIL_ON_NEW_TABLE_INHERITING_PRIVILEGES = `
  DO $$
  DECLARE
    leaks text;
  BEGIN
    CREATE TABLE public.zz_privileges_probe (id int);

    SELECT string_agg(r.rolname || ' ' || p, ', ' ORDER BY r.rolname, p) INTO leaks
    FROM (VALUES ('anon'), ('authenticated')) AS r(rolname)
    CROSS JOIN LATERAL unnest(
      ${FORBIDDEN_FOR_API_ROLES} || ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE']
    ) AS p
    WHERE has_table_privilege(r.rolname, 'public.zz_privileges_probe'::regclass, p);

    DROP TABLE public.zz_privileges_probe;

    IF leaks IS NOT NULL THEN
      RAISE EXCEPTION 'Tabela nova herda: %', leaks;
    END IF;
  END $$;
`;

describe('Privilégios das tabelas (Integration)', () => {
  it('anon e authenticated não têm TRUNCATE, REFERENCES, TRIGGER nem MAINTAIN em nenhuma tabela do public', async () => {
    const { error } = await runAsAdmin(FAIL_ON_EXTRA_PRIVILEGES);

    expect(error?.message).toBeUndefined();
  });

  it('anon não escreve em nenhuma tabela do public', async () => {
    const { error } = await runAsAdmin(FAIL_ON_ANON_WRITE);

    expect(error?.message).toBeUndefined();
  });

  it('toda tabela do public tem RLS ligado', async () => {
    const { error } = await runAsAdmin(FAIL_ON_TABLE_WITHOUT_RLS);

    expect(error?.message).toBeUndefined();
  });

  it('uma tabela nova, sem GRANT nem REVOKE próprios, nasce sem nenhum privilégio para anon e authenticated', async () => {
    const { error } = await runAsAdmin(FAIL_ON_NEW_TABLE_INHERITING_PRIVILEGES);

    expect(error?.message).toBeUndefined();
  });
});
