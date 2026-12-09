-- Itens equipados (#365, desenho de rolagens, seção 5): "equipado" quer dizer "esta pilha está à
-- mão". Um booleano por pilha (dona, R1), só nos lugares do personagem.
--
-- Só acrescenta (RULES_REFERENCE §9) e pode rodar de novo sem mudar nada (o teste roda a migração
-- outra vez numa transação desfeita):
--
-- 1. A coluna, com padrão constante: o Postgres não reescreve a tabela e toda linha que já existe
--    lê false, sem UPDATE. Nenhuma entrada muda.
-- 2. Um gatilho que segura a regra em qualquer caminho (inclusive um UPDATE direto de container_id):
--    no baú da mesa nunca fica true; ao trocar de dono, vira false.
-- 3. Desfazer uma remoção devolve o equipado: add_inventory_item_once ganha uma versão com
--    p_equipped. A de quatro parâmetros fica como está, para o app já publicado. O parâmetro novo
--    é obrigatório (não DEFAULT) para o PostgREST não achar duas candidatas na chamada antiga.
-- 4. Mover uma pilha inteira ou parte dela, juntando com a do mesmo item no destino.
-- 5. Duplicar copia o equipado.

-- 1. A coluna

ALTER TABLE public.inventory_items
  ADD COLUMN IF NOT EXISTS equipped boolean NOT NULL DEFAULT false;

-- 2. O equipado não sai do personagem
--
-- No baú da mesa (e na algibeira), false. Mudar de lugar para outro dono (o baú da mesa ou outro personagem),
-- false. Dentro do mesmo personagem, mantém. SECURITY DEFINER para ler os dois lugares mesmo sem
-- RLS que os mostre; só lê containers pelo id e não devolve nada a quem chamou.
CREATE OR REPLACE FUNCTION private.keep_equipped_with_owner()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_new_character uuid;
  v_new_kind text;
  v_old_character uuid;
BEGIN
  IF NOT NEW.equipped THEN
    RETURN NEW;
  END IF;

  SELECT character_id, kind INTO v_new_character, v_new_kind
  FROM public.containers
  WHERE id = NEW.container_id;
  -- Only the character's backpacks and chests hold what is at hand (desenho, seção 5)
  IF v_new_character IS NULL OR v_new_kind NOT IN ('backpack', 'chest') THEN
    NEW.equipped := false;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.container_id IS DISTINCT FROM OLD.container_id THEN
    SELECT character_id INTO v_old_character
    FROM public.containers
    WHERE id = OLD.container_id;
    IF v_old_character IS DISTINCT FROM v_new_character THEN
      NEW.equipped := false;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.keep_equipped_with_owner() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE TRIGGER trg_inventory_items_keep_equipped
  BEFORE INSERT OR UPDATE OF container_id, equipped ON public.inventory_items
  FOR EACH ROW
  EXECUTE FUNCTION private.keep_equipped_with_owner();

-- 3. Desfazer devolve o equipado
--
-- Igual à de quatro parâmetros, mas grava p_equipped. Somar a uma pilha que já está no lugar (alguém
-- pôs o mesmo item de novo antes do desfazer): fica equipada se qualquer uma das duas estava. O
-- gatilho acima cuida do baú da mesa.
CREATE OR REPLACE FUNCTION public.add_inventory_item_once(
  p_container_id uuid,
  p_item_ref text,
  p_quantity integer,
  p_key uuid,
  p_equipped boolean
)
RETURNS public.inventory_items
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_row public.inventory_items;
BEGIN
  IF NOT private.claim_write_operation(p_key) THEN
    SELECT * INTO v_row
    FROM public.inventory_items
    WHERE container_id = p_container_id AND item_ref = p_item_ref;
    IF FOUND THEN
      RETURN v_row;
    END IF;
    -- A entrada saiu depois da primeira vez: soma de novo, como se a chave fosse nova
  END IF;

  INSERT INTO public.inventory_items (container_id, item_ref, quantity, equipped)
  VALUES (p_container_id, p_item_ref, p_quantity, COALESCE(p_equipped, false))
  ON CONFLICT (container_id, item_ref) DO UPDATE
    SET quantity = LEAST(public.inventory_items.quantity + EXCLUDED.quantity, 9999),
        equipped = public.inventory_items.equipped OR EXCLUDED.equipped
  RETURNING * INTO v_row;
  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.add_inventory_item_once(uuid, text, integer, uuid, boolean)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_inventory_item_once(uuid, text, integer, uuid, boolean)
  TO authenticated, service_role;

-- 4. Mover
--
-- Move p_quantity da entrada p_item_id (de um lugar do dono p_owner_id, personagem ou mesa) para o
-- lugar p_container_id. A pilha inteira muda de lugar; parte dela vira uma linha nova no destino e
-- a de origem fica com o resto. Se o destino já tem o mesmo item, as duas viram uma (UNIQUE
-- (container_id, item_ref)).
--
-- O equipado (desenho, seção 5): a parte que chega segue o destino (mantém no mesmo personagem,
-- false noutro dono); a de origem mantém. Ao juntar, true só se o destino é do mesmo personagem e
-- qualquer uma das duas estava equipada; senão false.
--
-- Devolve a entrada no destino, ou null quando a entrada não é desse dono ou quem chama não pode
-- mexer nela. Mover mais do que cabe no destino (9999) falha com 'item_quantity_limit', em vez de
-- cortar: mover não perde itens. Chave repetida: não move de novo e devolve a entrada no destino.
-- SECURITY INVOKER: o RLS e os limites valem para a origem e o destino.
CREATE OR REPLACE FUNCTION public.move_inventory_item(
  p_owner_id uuid,
  p_item_id uuid,
  p_container_id uuid,
  p_quantity integer,
  p_key uuid
)
RETURNS public.inventory_items
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_source public.inventory_items;
  v_source_character uuid;
  v_target_character uuid;
  v_target_kind text;
  v_same_character boolean;
  v_target public.inventory_items;
  v_row public.inventory_items;
BEGIN
  -- FOR UPDATE OF i: trava a entrada e, com RLS, só a acha quem pode escrevê-la
  SELECT i.* INTO v_source
  FROM public.inventory_items AS i
  JOIN public.containers AS c ON c.id = i.container_id
  WHERE i.id = p_item_id AND p_owner_id IN (c.character_id, c.party_id)
  FOR UPDATE OF i;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT character_id INTO v_source_character
  FROM public.containers WHERE id = v_source.container_id;
  SELECT character_id, kind INTO v_target_character, v_target_kind
  FROM public.containers WHERE id = p_container_id;
  IF NOT FOUND OR v_target_kind = 'coin_pouch' THEN
    RAISE EXCEPTION USING MESSAGE = 'container_not_found', ERRCODE = 'P0001';
  END IF;

  -- A chave só é gasta depois de achar a entrada: um null não queima a chave
  IF NOT private.claim_write_operation(p_key) THEN
    SELECT * INTO v_row
    FROM public.inventory_items
    WHERE container_id = p_container_id AND item_ref = v_source.item_ref;
    RETURN v_row;
  END IF;

  IF p_quantity IS NULL OR p_quantity < 1 OR p_quantity > v_source.quantity THEN
    RAISE EXCEPTION USING MESSAGE = 'item_quantity_conflict', ERRCODE = 'P0001';
  END IF;
  IF p_container_id = v_source.container_id THEN
    RETURN v_source;
  END IF;

  v_same_character := v_target_character IS NOT NULL
    AND v_target_character IS NOT DISTINCT FROM v_source_character;

  -- Em laço: se outra transação pôs o mesmo item no destino depois da leitura (o FOR UPDATE não
  -- trava uma linha que ainda não existe), a gravação bate na UNIQUE e a volta seguinte junta as
  -- duas pilhas
  LOOP
    SELECT * INTO v_target
    FROM public.inventory_items
    WHERE container_id = p_container_id AND item_ref = v_source.item_ref
    FOR UPDATE;

    IF FOUND THEN
      IF v_target.quantity + p_quantity > 9999 THEN
        RAISE EXCEPTION USING MESSAGE = 'item_quantity_limit', ERRCODE = 'P0001';
      END IF;
      UPDATE public.inventory_items
      SET quantity = v_target.quantity + p_quantity,
          equipped = v_same_character AND (v_target.equipped OR v_source.equipped)
      WHERE id = v_target.id
      RETURNING * INTO v_row;
      IF p_quantity = v_source.quantity THEN
        DELETE FROM public.inventory_items WHERE id = v_source.id;
      ELSE
        UPDATE public.inventory_items
        SET quantity = v_source.quantity - p_quantity
        WHERE id = v_source.id;
      END IF;
      RETURN v_row;
    END IF;

    BEGIN
      IF p_quantity = v_source.quantity THEN
        UPDATE public.inventory_items
        SET container_id = p_container_id,
            equipped = v_same_character AND v_source.equipped
        WHERE id = v_source.id
        RETURNING * INTO v_row;
      ELSE
        INSERT INTO public.inventory_items (container_id, item_ref, quantity, equipped)
        VALUES (
          p_container_id, v_source.item_ref, p_quantity, v_same_character AND v_source.equipped
        )
        RETURNING * INTO v_row;
        UPDATE public.inventory_items
        SET quantity = v_source.quantity - p_quantity
        WHERE id = v_source.id;
      END IF;
      RETURN v_row;
    EXCEPTION WHEN unique_violation THEN
      -- A pilha do destino apareceu agora: junta na próxima volta
    END;
  END LOOP;
  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.move_inventory_item(uuid, uuid, uuid, integer, uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.move_inventory_item(uuid, uuid, uuid, integer, uuid)
  TO authenticated, service_role;

-- 5. Duplicar copia o equipado
--
-- A mesma função de 20261102201453_inventory.sql (seção 6), com equipped junto de item_ref e
-- quantity.
CREATE OR REPLACE FUNCTION public.duplicate_character(p_character_id uuid, p_name text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_id uuid;
  v_match uuid;
  v_copy_pouch uuid;
  v_copy_backpack uuid;
  v_target uuid;
  r record;
BEGIN
  INSERT INTO public.characters (
    owner_id, name, system, level, attributes, system_data, hp_current, hp_max, theme_color, kind
  )
  SELECT owner_id, p_name, system, level, attributes, system_data, hp_current, hp_max,
         theme_color, kind
  FROM public.characters
  WHERE id = p_character_id AND owner_id = (SELECT auth.uid()) AND deleted_at IS NULL
  RETURNING id INTO v_id;
  IF v_id IS NULL THEN
    RAISE EXCEPTION USING MESSAGE = 'character_not_found', ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.character_lore (
    character_id, age, height, weight, eyes, skin, hair, personality_traits, ideals, bonds, flaws,
    backstory, allies_and_enemies, organizations, treasure
  )
  SELECT v_id, age, height, weight, eyes, skin, hair, personality_traits, ideals, bonds, flaws,
         backstory, allies_and_enemies, organizations, treasure
  FROM public.character_lore
  WHERE character_id = p_character_id;

  INSERT INTO public.character_spells (character_id, spell_ref, is_prepared)
  SELECT v_id, spell_ref, is_prepared
  FROM public.character_spells
  WHERE character_id = p_character_id;

  SELECT id INTO v_match
  FROM public.containers
  WHERE character_id = p_character_id AND kind = 'backpack'
  ORDER BY position, created_at, id
  LIMIT 1;

  SELECT id INTO v_copy_pouch
  FROM public.containers
  WHERE character_id = v_id AND kind = 'coin_pouch';

  SELECT id INTO v_copy_backpack
  FROM public.containers
  WHERE character_id = v_id AND kind = 'backpack';

  FOR r IN
    SELECT id, kind, name, position, coins
    FROM public.containers
    WHERE character_id = p_character_id
    ORDER BY position, created_at, id
  LOOP
    IF r.kind = 'coin_pouch' OR r.id = v_match THEN
      v_target := CASE WHEN r.kind = 'coin_pouch' THEN v_copy_pouch ELSE v_copy_backpack END;
      UPDATE public.containers
      SET name = r.name, position = r.position, coins = r.coins
      WHERE id = v_target;
    ELSE
      INSERT INTO public.containers (character_id, kind, name, position, coins)
      VALUES (v_id, r.kind, r.name, r.position, r.coins)
      RETURNING id INTO v_target;
    END IF;

    INSERT INTO public.inventory_items (container_id, item_ref, quantity, equipped)
    SELECT v_target, item_ref, quantity, equipped
    FROM public.inventory_items
    WHERE container_id = r.id;
  END LOOP;

  RETURN v_id;
END;
$$;
