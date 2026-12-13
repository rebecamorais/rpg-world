-- Homebrew: magias (docs/plans/2026-12-13-homebrew-magias.md; M1 e M2 aprovadas pela dona em 13/12).
--
-- Só alarga o que já existe:
-- 1. `homebrew_entries.type` aceita `spell`, e `data` cabe uma magia (descrição de até 4000
--    caracteres, que em UTF-8 pode passar dos 8 KB de antes).
-- 2. A leitura pela ficha (`character_homebrew_entries`) passa a olhar também o grimório: quem lê a
--    ficha (o dono, o mestre de uma mesa em que ela está) lê as magias homebrew que ela conhece,
--    com as mesmas regras dos itens (só o que a ficha tem, só do dono dela).

ALTER TABLE public.homebrew_entries
  DROP CONSTRAINT homebrew_entries_type_check,
  ADD CONSTRAINT homebrew_entries_type_check CHECK (type IN ('item', 'spell')),
  DROP CONSTRAINT homebrew_entries_data_check,
  ADD CONSTRAINT homebrew_entries_data_check
    CHECK (jsonb_typeof(data) = 'object' AND pg_column_size(data) <= 24576);

CREATE OR REPLACE FUNCTION public.character_homebrew_entries(p_character_id uuid, p_ids uuid[])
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
    -- A chave que a ficha guarda (`dnd5e:homebrew:<tipo>:<id>`); um sistema novo traz a dele
    AND h.system = 'dnd_5e'
    AND (
      (h.type = 'item' AND EXISTS (
        SELECT 1
        FROM public.inventory_items AS i
        JOIN public.containers AS ct ON ct.id = i.container_id
        WHERE ct.character_id = c.id
          AND i.item_ref = 'dnd5e:homebrew:item:' || h.id::text
      ))
      OR (h.type = 'spell' AND EXISTS (
        SELECT 1
        FROM public.character_spells AS s
        WHERE s.character_id = c.id
          AND s.spell_ref = 'dnd5e:homebrew:spell:' || h.id::text
      ))
    );
$$;

REVOKE ALL ON FUNCTION public.character_homebrew_entries(uuid, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.character_homebrew_entries(uuid, uuid[])
  TO authenticated, service_role;
