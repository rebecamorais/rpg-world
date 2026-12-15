-- Homebrew, segunda parte (docs/plans/homebrew-gap-analysis.md, "Revisão de 13/12").
--
-- 1. Quem lê uma ficha lê os itens homebrew que estão nela, e só esses.
--    O RLS de `homebrew_entries` continua só do dono: a biblioteca de ninguém fica à vista. Esta
--    função responde, para uma ficha que quem chama pode ler (o dono, ou o mestre de uma mesa em
--    que ela está, como em `containers`), as entradas que a mochila dela carrega. Ela não lista
--    nada que a ficha não carregue, e só devolve entradas do dono da ficha: uma chave de outra
--    pessoa gravada direto pela Data API numa mochila não abre a entrada dela.
--
-- 2. O limite conta os ativos. 200 ativos por pessoa, e no máximo 1000 com os arquivados, que não
--    se apagam (as fichas que já usam continuam lendo). Antes, 200 arquivados travavam a pessoa.
--    Desarquivar (`archived_at` volta a NULL, que a Data API permite) também passa pelo limite.

CREATE FUNCTION public.character_homebrew_entries(p_character_id uuid, p_ids uuid[])
RETURNS TABLE (
  id              uuid,
  owner_id        uuid,
  system          text,
  type            text,
  name            text,
  data            jsonb,
  schema_version  smallint,
  created_at      timestamptz,
  updated_at      timestamptz,
  archived_at     timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT h.id, h.owner_id, h.system, h.type, h.name, h.data, h.schema_version,
         h.created_at, h.updated_at, h.archived_at
  FROM public.homebrew_entries AS h
  JOIN public.characters AS c ON c.id = p_character_id AND c.owner_id = h.owner_id
  WHERE h.id = ANY (p_ids)
    AND pg_catalog.cardinality(p_ids) <= 500
    AND (
      c.owner_id = (SELECT auth.uid())
      OR c.id IN (SELECT private.gm_readable_character_ids())
    )
    -- A chave que a ficha guarda (`dnd5e:homebrew:item:<id>`); um sistema novo traz a dele
    AND h.system = 'dnd_5e'
    AND EXISTS (
      SELECT 1
      FROM public.inventory_items AS i
      JOIN public.containers AS ct ON ct.id = i.container_id
      WHERE ct.character_id = c.id
        AND i.item_ref = 'dnd5e:homebrew:' || h.type || ':' || h.id::text
    );
$$;

REVOKE ALL ON FUNCTION public.character_homebrew_entries(uuid, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.character_homebrew_entries(uuid, uuid[])
  TO authenticated, service_role;

CREATE OR REPLACE FUNCTION private.limit_homebrew_entries()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NOT (OLD.archived_at IS NOT NULL AND NEW.archived_at IS NULL) THEN
    RETURN NEW;
  END IF;
  IF (SELECT auth.uid()) IS NOT NULL AND NEW.owner_id <> (SELECT auth.uid()) THEN
    RETURN NEW;
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('homebrew_entries'),
    pg_catalog.hashtext(NEW.owner_id::text)
  );
  IF (SELECT count(*) FROM public.homebrew_entries
      WHERE owner_id = NEW.owner_id AND archived_at IS NULL) >= 200
     OR (TG_OP = 'INSERT'
         AND (SELECT count(*) FROM public.homebrew_entries WHERE owner_id = NEW.owner_id) >= 1000)
  THEN
    RAISE EXCEPTION USING MESSAGE = 'homebrew_limit_reached', ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.limit_homebrew_entries() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_homebrew_entries_limit_unarchive
  BEFORE UPDATE OF archived_at ON public.homebrew_entries
  FOR EACH ROW EXECUTE FUNCTION private.limit_homebrew_entries();
