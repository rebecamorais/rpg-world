-- Privilégios de tabela que a Data API não usa.
--
-- A API só emite SELECT, INSERT, UPDATE e DELETE (e o RLS filtra as linhas). TRUNCATE,
-- REFERENCES, TRIGGER e MAINTAIN (este só existe no Postgres 17) não passam pelo RLS
-- (o TRUNCATE) ou não têm uso para anon e authenticated. As tabelas de hoje já saíram
-- limpas dos REVOKE ALL de cada migration, mas o padrão do papel que roda as migrations
-- (postgres, schema public) ainda entrega esses quatro a anon e authenticated em toda
-- tabela nova que esquecer o próprio REVOKE. Esta migration:
--   1. tira o padrão das tabelas futuras (e UPDATE das sequências futuras, que ninguém usa);
--   2. repete a limpeza nas tabelas que existem, caso alguma tenha escapado.
-- Não toca SELECT, INSERT, UPDATE nem DELETE de ninguém, nem service_role, nem os
-- schemas auth e storage. Só remove; revogar o que o papel não tem não faz nada, então
-- pode rodar de novo. O app no ar só usa as quatro operações da API, então não há janela.

DO $$
DECLARE
  unused text := CASE
    WHEN current_setting('server_version_num')::int >= 170000
      THEN 'TRUNCATE, REFERENCES, TRIGGER, MAINTAIN'
    ELSE 'TRUNCATE, REFERENCES, TRIGGER'
  END;
  t record;
BEGIN
  -- Locks de catálogo curtos: desiste em vez de enfileirar atrás de uma transação longa.
  SET LOCAL lock_timeout = '3s';

  EXECUTE format(
    'ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE %s ON TABLES FROM anon, authenticated',
    unused
  );
  ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    REVOKE UPDATE ON SEQUENCES FROM anon, authenticated;

  FOR t IN
    SELECT c.oid::regclass AS rel
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'v', 'm')
  LOOP
    EXECUTE format('REVOKE %s ON TABLE %s FROM anon, authenticated', unused, t.rel);
    -- anon never writes: the public catalog it used to read is in content files now.
    EXECUTE format('REVOKE INSERT, UPDATE, DELETE ON TABLE %s FROM anon', t.rel);
  END LOOP;
END $$;
