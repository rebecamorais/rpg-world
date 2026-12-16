-- Prints the DDL for what OUR migrations created inside schemas that Supabase manages (auth, storage,
-- realtime). `supabase db dump` leaves those schemas out of schema.sql, so without this file a restored
-- project has no profile for new sign-ups, no avatar uploads and no live updates in the party.
--
-- Ours = a trigger whose function lives outside the managed schemas, every policy (Supabase ships none
-- in these schemas) and every right on their tables that `postgres` granted. The names are schema-qualified because search_path is empty.
\set ON_ERROR_STOP on
SET search_path = '';

SELECT pg_catalog.format('DROP TRIGGER IF EXISTS %I ON %I.%I;', t.tgname, n.nspname, c.relname)
  || E'\n' || pg_catalog.pg_get_triggerdef(t.oid) || ';'
FROM pg_catalog.pg_trigger t
JOIN pg_catalog.pg_class c ON c.oid = t.tgrelid
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
JOIN pg_catalog.pg_proc p ON p.oid = t.tgfoid
JOIN pg_catalog.pg_namespace fn ON fn.oid = p.pronamespace
WHERE NOT t.tgisinternal
  AND n.nspname IN ('auth', 'storage', 'realtime')
  AND fn.nspname NOT IN ('auth', 'storage', 'realtime', 'pg_catalog')
ORDER BY n.nspname, c.relname, t.tgname;

SELECT pg_catalog.format('DROP POLICY IF EXISTS %I ON %I.%I;', policyname, schemaname, tablename)
  || E'\n' || pg_catalog.format('CREATE POLICY %I ON %I.%I AS %s FOR %s TO %s', policyname, schemaname, tablename,
       permissive, cmd,
       (SELECT pg_catalog.string_agg(CASE r WHEN 'public' THEN 'PUBLIC' ELSE pg_catalog.quote_ident(r) END, ', ')
        FROM pg_catalog.unnest(roles) AS r))
  || COALESCE(E'\n  USING (' || qual || ')', '')
  || COALESCE(E'\n  WITH CHECK (' || with_check || ')', '')
  || ';'
FROM pg_catalog.pg_policies
WHERE schemaname IN ('auth', 'storage', 'realtime')
ORDER BY schemaname, tablename, policyname;

SELECT pg_catalog.format('GRANT %s%s ON %I.%I TO %s%s;', g.privilege_type, g.columns, g.nspname, g.relname,
         CASE WHEN g.grantee = 0 THEN 'PUBLIC' ELSE pg_catalog.quote_ident(pg_catalog.pg_get_userbyid(g.grantee)) END,
         CASE WHEN g.is_grantable THEN ' WITH GRANT OPTION' ELSE '' END)
FROM (
  SELECT n.nspname, c.relname, '' AS columns, a.*
  FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  CROSS JOIN LATERAL pg_catalog.aclexplode(c.relacl) AS a
  WHERE c.relkind IN ('r', 'p', 'v')
  UNION ALL
  SELECT n.nspname, c.relname, pg_catalog.format(' (%I)', t.attname), a.*
  FROM pg_catalog.pg_attribute t
  JOIN pg_catalog.pg_class c ON c.oid = t.attrelid
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  CROSS JOIN LATERAL pg_catalog.aclexplode(t.attacl) AS a
  WHERE c.relkind IN ('r', 'p', 'v')
) AS g
WHERE g.nspname IN ('auth', 'storage', 'realtime')
  AND pg_catalog.pg_get_userbyid(g.grantor) = 'postgres'
  AND pg_catalog.pg_get_userbyid(g.grantee) <> 'postgres'
ORDER BY g.nspname, g.relname, 1;
