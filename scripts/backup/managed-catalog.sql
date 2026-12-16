-- Used by rehearse.sh: everything in the schemas Supabase manages, straight from the catalogs, so a kind
-- of object that managed-objects.sql doesn't know how to export still shows up as a difference.
\set ON_ERROR_STOP on
SET search_path = '';

WITH managed AS (
  SELECT oid, nspname FROM pg_catalog.pg_namespace WHERE nspname IN ('auth', 'storage', 'realtime')
), relations AS (
  SELECT c.*, m.nspname FROM pg_catalog.pg_class c JOIN managed m ON m.oid = c.relnamespace
  -- realtime.messages has one partition per day, named by date
  WHERE NOT c.relispartition AND c.relname !~ '^messages_[0-9_]+'
)
SELECT line FROM (
  SELECT pg_catalog.format('relation %s.%s kind=%s rls=%s acl=%s', nspname, relname, relkind, relrowsecurity,
    (SELECT pg_catalog.array_agg(a::text ORDER BY a::text) FROM pg_catalog.unnest(relacl) a)) AS line FROM relations
  UNION ALL
  SELECT pg_catalog.format('column %s.%s.%s acl=%s', r.nspname, r.relname, t.attname,
    (SELECT pg_catalog.array_agg(a::text ORDER BY a::text) FROM pg_catalog.unnest(t.attacl) a))
  FROM relations r JOIN pg_catalog.pg_attribute t ON t.attrelid = r.oid WHERE t.attacl IS NOT NULL
  UNION ALL
  SELECT pg_catalog.format('trigger %s enabled=%s', pg_catalog.pg_get_triggerdef(t.oid), t.tgenabled)
  FROM pg_catalog.pg_trigger t JOIN relations r ON r.oid = t.tgrelid WHERE NOT t.tgisinternal
  UNION ALL
  SELECT pg_catalog.format('policy %s', p::text) FROM pg_catalog.pg_policies p JOIN managed m ON m.nspname = p.schemaname
  UNION ALL
  SELECT pg_catalog.format('function %s acl=%s', pg_catalog.pg_get_function_identity_arguments(p.oid) || ' ' || m.nspname || '.' || p.proname,
    (SELECT pg_catalog.array_agg(a::text ORDER BY a::text) FROM pg_catalog.unnest(p.proacl) a))
  FROM pg_catalog.pg_proc p JOIN managed m ON m.oid = p.pronamespace
  UNION ALL
  SELECT pg_catalog.format('comment %s %s', pg_catalog.pg_describe_object(d.classoid, d.objoid, d.objsubid), d.description)
  FROM pg_catalog.pg_description d
  WHERE d.classoid = 'pg_catalog.pg_policy'::pg_catalog.regclass OR d.classoid = 'pg_catalog.pg_trigger'::pg_catalog.regclass
) AS lines
ORDER BY line COLLATE "C";
