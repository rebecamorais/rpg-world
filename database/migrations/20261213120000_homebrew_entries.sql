-- Homebrew: o conteúdo que a pessoa cria (plano docs/plans/2026-10-15-conteudo-e-homebrew.md,
-- passo 4; desenho do recorte em docs/plans/homebrew-gap-analysis.md).
--
-- Uma tabela genérica, como o plano pede: `system` e `type` dizem o que é, e `data` guarda os
-- campos do tipo, validados no servidor pelo schema do sistema (o banco só barra o formato e o
-- tamanho). Este primeiro recorte só tem itens (`type = 'item'`) e só `private`: o dono lê e
-- escreve, mais ninguém. `party` e `public` ficam para depois, com decisão da dona.
--
-- A ficha aponta para uma entrada pela chave `dnd5e:homebrew:item:<id>`, numa coluna TEXT sem FK
-- (`inventory_items.item_ref`), como faz com o SRD. Por isso "excluir" é arquivar
-- (`archived_at`): quem já usa continua vendo a última versão, só some da busca.

CREATE TABLE public.homebrew_entries (
  id              uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id        uuid         NOT NULL REFERENCES public.profile (id) ON DELETE CASCADE,
  -- Texto, não enum: um sistema novo não pede migration (o banco guarda `dnd_5e`)
  system          text         NOT NULL CHECK (system ~ '^[a-z0-9_]{1,40}$'),
  type            text         NOT NULL CHECK (type IN ('item')),
  name            text         NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
  data            jsonb        NOT NULL
                               CHECK (jsonb_typeof(data) = 'object' AND pg_column_size(data) <= 8192),
  schema_version  smallint     NOT NULL DEFAULT 1 CHECK (schema_version >= 1),
  visibility      text         NOT NULL DEFAULT 'private' CHECK (visibility IN ('private')),
  created_at      timestamptz  NOT NULL DEFAULT now(),
  updated_at      timestamptz  NOT NULL DEFAULT now(),
  archived_at     timestamptz
);

-- A lista do dono (tela e limite) e a cascata da chave estrangeira
CREATE INDEX idx_homebrew_entries_owner ON public.homebrew_entries (owner_id, system, type);

-- Dois itens ativos do mesmo dono não têm o mesmo nome (sem diferenciar maiúsculas): na lista da
-- mochila eles seriam iguais. Um arquivado libera o nome.
CREATE UNIQUE INDEX uq_homebrew_entries_active_name
  ON public.homebrew_entries (owner_id, system, type, lower(btrim(name)))
  WHERE archived_at IS NULL;

CREATE TRIGGER trg_homebrew_entries_updated_at
  BEFORE UPDATE ON public.homebrew_entries
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- O dono, o sistema, o tipo e a criação não mudam depois de criada a entrada.
CREATE FUNCTION private.keep_homebrew_identity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.owner_id <> OLD.owner_id OR NEW.system <> OLD.system OR NEW.type <> OLD.type
     OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION USING MESSAGE = 'homebrew_identity_immutable', ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_homebrew_entries_identity
  BEFORE UPDATE ON public.homebrew_entries
  FOR EACH ROW EXECUTE FUNCTION private.keep_homebrew_identity();

-- No máximo 200 entradas por pessoa, arquivadas inclusive. O BEFORE INSERT roda antes do RLS:
-- uma linha de outro dono passa sem contar nada, para o RLS recusar com o erro dele (como os
-- limites da mochila). Sem usuário (service_role, seed), o limite vale sempre.
CREATE FUNCTION private.limit_homebrew_entries()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF (SELECT auth.uid()) IS NOT NULL AND NEW.owner_id <> (SELECT auth.uid()) THEN
    RETURN NEW;
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('homebrew_entries'),
    pg_catalog.hashtext(NEW.owner_id::text)
  );
  IF (SELECT count(*) FROM public.homebrew_entries WHERE owner_id = NEW.owner_id) >= 200 THEN
    RAISE EXCEPTION USING MESSAGE = 'homebrew_limit_reached', ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.limit_homebrew_entries(), private.keep_homebrew_identity()
  FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_homebrew_entries_limit
  BEFORE INSERT ON public.homebrew_entries
  FOR EACH ROW EXECUTE FUNCTION private.limit_homebrew_entries();

ALTER TABLE public.homebrew_entries ENABLE ROW LEVEL SECURITY;

-- Só `private` por enquanto: todas as políticas são do dono
CREATE POLICY "homebrew_entries_select_owner"
  ON public.homebrew_entries FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = owner_id);

CREATE POLICY "homebrew_entries_insert_owner"
  ON public.homebrew_entries FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = owner_id);

CREATE POLICY "homebrew_entries_update_owner"
  ON public.homebrew_entries FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = owner_id)
  WITH CHECK ((SELECT auth.uid()) = owner_id);

-- Grants (a migração 20261020130000 revoga por padrão). O app nunca apaga uma entrada (arquiva);
-- o DELETE fica para a exclusão de conta, que passa pela cascata do profile.
REVOKE ALL ON TABLE public.homebrew_entries FROM anon, authenticated, service_role;

GRANT SELECT, INSERT ON TABLE public.homebrew_entries TO authenticated;
GRANT UPDATE (name, data, schema_version, archived_at) ON TABLE public.homebrew_entries
  TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.homebrew_entries TO service_role;
