-- The armor a generic magic armor is made of ("+1 Armor" of chain mail), per inventory entry
-- (docs/plans/2026-12-14-armadura-homebrew-preparo.md, AC-M, design B).
--
-- `item_ref` stays the plain catalog key. The chosen base goes into `base_item_ref`, the base's full
-- catalog key (`dnd5e:srd-5.1:item:chain-mail`), and it is part of the stack's identity: two "+1
-- Armor" made of different armors are two stacks; two of the same armor are one.
--
-- Replay-safe (the tests run the file again in a rolled-back transaction):
--
-- 1. The column, nullable: no rewrite, every existing row reads "no base" and nothing changes.
--    A format CHECK, and a VALIDATED CHECK that `item_ref` never carries a decorated base
--    (`…@chain-mail`). Validating scans the table once: a legacy row with `@` fails this migration
--    loudly instead of breaking a restore later (pg_restore loads data with CHECKs active).
-- 2. The identity. **Deliberate exception to RULES_REFERENCE §9 (migrations only add), for the
--    owner to accept at merge:** the old UNIQUE (container_id, item_ref) is dropped, after the new
--    unique index (container_id, item_ref, base_item_ref) NULLS NOT DISTINCT is created, in the
--    same transaction. The new rule only relaxes the old one: every set of rows the old constraint
--    accepted, the new index accepts. A function still written with ON CONFLICT (container_id,
--    item_ref) fails with 42P10 instead of merging stacks of different bases.
-- 3. `base_item_ref` is a mutable identity column, changed only by set_inventory_item_base: a
--    trigger refuses any other change (a direct Data API UPDATE). The limit trigger's upsert
--    shortcut locks the matching stack FOR KEY SHARE; changing `base_item_ref` (a column of a
--    unique index) takes the row FOR UPDATE, so the two wait for each other and the count is
--    taken on the row as it is after the change: no 501st entry.
-- 3b. Why the old UNIQUE (container_id, item_ref) can't stay: it forbids exactly what this feature
--    needs (two stacks of one item with different bases), and a partial index can't be inferred
--    by `ON CONFLICT (container_id, item_ref)` either. Nothing in the app writes inventory_items
--    with an upsert: it goes through the functions below (replaced in this same transaction, same
--    signatures), so no app running during the deploy needs the old target.
-- 4. Every function that knows the stack's identity is replaced, same signatures and grants:
--    limit_inventory_items, add_inventory_item, add_inventory_item_once (4 and 5 parameters),
--    move_inventory_item and duplicate_character. Old signatures write stacks with no base, so an
--    app from before this migration can only create or merge stacks with no base (shown as
--    incomplete, never as a wrong AC).
-- 5. New: add_inventory_item_once with p_base_item_ref (undo and add with a base) and
--    set_inventory_item_base (choose the base of one unit of a stack, atomically). A key replay of
--    set_inventory_item_base returns the row it answered the first time
--    (private.write_operations.result_id, a new nullable column). p_base_item_ref NULL means "no
--    base"; the generated TypeScript types can't mark a function argument nullable, so callers
--    pass null through a cast.
-- 5b. move_inventory_item answers a repeated key with the entry the first call answered (the
--    entry it started from may be gone: it joined a stack), like set_inventory_item_base.
-- 6. Lock order. move_inventory_item and set_inventory_item_base take the owners' advisory locks
--    first (the ones the limit trigger takes, in a fixed order), then lock the entry and the stack
--    it would join in one statement, ordered by id, then read the entry again: two calls that
--    cross (A into B's stack while B goes into A's), or an add into the stack while one of its
--    units moves or takes a base, wait for each other instead of deadlocking (40P01).

-- 1. The column and its checks

ALTER TABLE public.inventory_items
  ADD COLUMN IF NOT EXISTS base_item_ref text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conrelid = 'public.inventory_items'::regclass
      AND conname = 'inventory_items_base_item_ref_format'
  ) THEN
    ALTER TABLE public.inventory_items
      ADD CONSTRAINT inventory_items_base_item_ref_format CHECK (
        base_item_ref IS NULL OR (
          char_length(base_item_ref) <= 120
          AND base_item_ref ~ '^dnd5e:[a-z0-9.-]+:item:[a-z0-9-]+$'
        )
      );
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conrelid = 'public.inventory_items'::regclass
      AND conname = 'inventory_items_item_ref_plain'
  ) THEN
    ALTER TABLE public.inventory_items
      ADD CONSTRAINT inventory_items_item_ref_plain CHECK (strpos(item_ref, '@') = 0);
  END IF;
END;
$$;

-- 2. The identity: the new index first, then the old constraint goes (same transaction). Its first
--    column is container_id, as the old constraint's was, so the cascade from containers keeps an
--    index.

CREATE UNIQUE INDEX IF NOT EXISTS inventory_items_container_item_base_key
  ON public.inventory_items (container_id, item_ref, base_item_ref) NULLS NOT DISTINCT;

ALTER TABLE public.inventory_items
  DROP CONSTRAINT IF EXISTS inventory_items_container_item_key;

-- 3. The base changes only through set_inventory_item_base, which marks the row it is changing in
--    a transaction-local setting. Nothing the Data API exposes can set it.

CREATE OR REPLACE FUNCTION private.keep_inventory_item_base()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.base_item_ref IS DISTINCT FROM OLD.base_item_ref
    AND pg_catalog.current_setting('rpg_world.inventory_base_item', true)
      IS DISTINCT FROM OLD.id::text
  THEN
    RAISE EXCEPTION USING MESSAGE = 'item_base_immutable', ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.keep_inventory_item_base() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE TRIGGER trg_inventory_items_keep_base
  BEFORE UPDATE OF base_item_ref ON public.inventory_items
  FOR EACH ROW
  EXECUTE FUNCTION private.keep_inventory_item_base();

-- The limit of 500 entries per owner: the same function as 20261102201453_inventory.sql, with the
-- upsert shortcut matching the base too (a new base is a new entry).
CREATE OR REPLACE FUNCTION private.limit_inventory_items()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_character uuid;
  v_party uuid;
  v_count bigint;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.container_id = OLD.container_id THEN
    RETURN NEW;
  END IF;

  SELECT character_id, party_id INTO v_character, v_party
  FROM public.containers
  WHERE id = NEW.container_id;
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;
  IF (SELECT auth.uid()) IS NOT NULL AND NOT private.can_write_owner(v_character, v_party) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND EXISTS (
    SELECT 1 FROM public.containers
    WHERE id = OLD.container_id
      AND character_id IS NOT DISTINCT FROM v_character
      AND party_id IS NOT DISTINCT FROM v_party
  ) THEN
    RETURN NEW;
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('inventory_items'),
    pg_catalog.hashtext(COALESCE(v_character, v_party)::text)
  );

  -- Adding to a stack already there (upsert) creates no entry. The stack stays locked (FOR KEY
  -- SHARE) until the end of the transaction, so neither a move nor a base change can take it away
  -- between this check and the ON CONFLICT; if one is under way, this waits and checks the row as
  -- it is after it.
  IF TG_OP = 'INSERT' THEN
    PERFORM 1 FROM public.inventory_items
    WHERE container_id = NEW.container_id
      AND item_ref = NEW.item_ref
      AND base_item_ref IS NOT DISTINCT FROM NEW.base_item_ref
    FOR KEY SHARE;
    IF FOUND THEN
      RETURN NEW;
    END IF;
  END IF;

  IF v_character IS NOT NULL THEN
    SELECT count(*) INTO v_count
    FROM public.inventory_items AS i
    JOIN public.containers AS c ON c.id = i.container_id
    WHERE c.character_id = v_character;
  ELSE
    SELECT count(*) INTO v_count
    FROM public.inventory_items AS i
    JOIN public.containers AS c ON c.id = i.container_id
    WHERE c.party_id = v_party;
  END IF;
  IF v_count >= 500 THEN
    RAISE EXCEPTION USING MESSAGE = 'item_limit', ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.limit_inventory_items() FROM PUBLIC, anon, authenticated;

-- 4. The functions that know the identity

-- Adds to the stack with no base (the signature of the app before this migration).
CREATE OR REPLACE FUNCTION public.add_inventory_item(
  p_container_id uuid,
  p_item_ref text,
  p_quantity integer
)
RETURNS public.inventory_items
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  INSERT INTO public.inventory_items (container_id, item_ref, quantity)
  VALUES (p_container_id, p_item_ref, p_quantity)
  ON CONFLICT (container_id, item_ref, base_item_ref) DO UPDATE
    SET quantity = LEAST(public.inventory_items.quantity + EXCLUDED.quantity, 9999)
  RETURNING *;
$$;

REVOKE ALL ON FUNCTION public.add_inventory_item(uuid, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_inventory_item(uuid, text, integer)
  TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.add_inventory_item_once(
  p_container_id uuid,
  p_item_ref text,
  p_quantity integer,
  p_key uuid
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
    WHERE container_id = p_container_id AND item_ref = p_item_ref AND base_item_ref IS NULL;
    IF FOUND THEN
      RETURN v_row;
    END IF;
  END IF;

  RETURN public.add_inventory_item(p_container_id, p_item_ref, p_quantity);
END;
$$;

REVOKE ALL ON FUNCTION public.add_inventory_item_once(uuid, text, integer, uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_inventory_item_once(uuid, text, integer, uuid)
  TO authenticated, service_role;

-- 5. Add (or undo a removal) with the base. The new parameter is required, not DEFAULT, so
--    PostgREST never sees two candidates for the older calls.
CREATE OR REPLACE FUNCTION public.add_inventory_item_once(
  p_container_id uuid,
  p_item_ref text,
  p_quantity integer,
  p_key uuid,
  p_equipped boolean,
  p_base_item_ref text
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
    WHERE container_id = p_container_id
      AND item_ref = p_item_ref
      AND base_item_ref IS NOT DISTINCT FROM p_base_item_ref;
    IF FOUND THEN
      RETURN v_row;
    END IF;
    -- The entry left after the first time: add again, as if the key were new
  END IF;

  INSERT INTO public.inventory_items (container_id, item_ref, base_item_ref, quantity, equipped)
  VALUES (p_container_id, p_item_ref, p_base_item_ref, p_quantity, COALESCE(p_equipped, false))
  ON CONFLICT (container_id, item_ref, base_item_ref) DO UPDATE
    SET quantity = LEAST(public.inventory_items.quantity + EXCLUDED.quantity, 9999),
        equipped = public.inventory_items.equipped OR EXCLUDED.equipped
  RETURNING * INTO v_row;
  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.add_inventory_item_once(uuid, text, integer, uuid, boolean, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_inventory_item_once(uuid, text, integer, uuid, boolean, text)
  TO authenticated, service_role;

-- The five-parameter version (undo with `equipped`, the app before this migration): no base.
CREATE OR REPLACE FUNCTION public.add_inventory_item_once(
  p_container_id uuid,
  p_item_ref text,
  p_quantity integer,
  p_key uuid,
  p_equipped boolean
)
RETURNS public.inventory_items
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT * FROM public.add_inventory_item_once(
    p_container_id, p_item_ref, p_quantity, p_key, p_equipped, NULL::text
  );
$$;

REVOKE ALL ON FUNCTION public.add_inventory_item_once(uuid, text, integer, uuid, boolean)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_inventory_item_once(uuid, text, integer, uuid, boolean)
  TO authenticated, service_role;

-- Remembers which entry a keyed write answered, so a repeated key returns it (set_inventory_item_base
-- and move_inventory_item). Does nothing without a key or a signed-in caller.
ALTER TABLE private.write_operations
  ADD COLUMN IF NOT EXISTS result_id uuid;

GRANT UPDATE (result_id) ON TABLE private.write_operations TO authenticated, service_role;

CREATE OR REPLACE FUNCTION private.remember_write_result(p_key uuid, p_result uuid)
RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  UPDATE private.write_operations
  SET result_id = p_result
  WHERE p_key IS NOT NULL
    AND user_id = (SELECT auth.uid())
    AND key = p_key;
$$;

REVOKE ALL ON FUNCTION private.remember_write_result(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.remember_write_result(uuid, uuid) TO authenticated, service_role;

-- Move: the same function as 20261208120000_inventory_equipped.sql, matching (and carrying) the
-- base, and answering a repeated key with the entry the first call answered. The app doesn't call
-- it yet; the Data API does.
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
  v_target_owner uuid;
  v_lock_owner uuid;
  v_same_character boolean;
  v_target public.inventory_items;
  v_row public.inventory_items;
  v_locked public.inventory_items;
  v_found boolean;
  v_uid uuid := (SELECT auth.uid());
  v_done uuid;
BEGIN
  -- A replay: the row the first call answered, even when the entry it started from is gone (it
  -- joined a stack and was deleted). Nothing is moved a second time.
  IF p_key IS NOT NULL AND v_uid IS NOT NULL THEN
    SELECT result_id INTO v_done
    FROM private.write_operations
    WHERE user_id = v_uid AND key = p_key;
    IF FOUND AND v_done IS NOT NULL THEN
      SELECT * INTO v_row FROM public.inventory_items WHERE id = v_done;
      RETURN v_row;
    END IF;
  END IF;

  SELECT i.* INTO v_source
  FROM public.inventory_items AS i
  JOIN public.containers AS c ON c.id = i.container_id
  WHERE i.id = p_item_id AND p_owner_id IN (c.character_id, c.party_id);
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT character_id, kind, COALESCE(character_id, party_id)
  INTO v_target_character, v_target_kind, v_target_owner
  FROM public.containers WHERE id = p_container_id;
  IF NOT FOUND OR v_target_kind = 'coin_pouch' THEN
    RAISE EXCEPTION USING MESSAGE = 'container_not_found', ERRCODE = 'P0001';
  END IF;

  -- The owners' locks first, in a fixed order, the same ones the limit trigger takes: a row lock
  -- taken before them could wait on an add that holds one of them and wants that row
  FOR v_lock_owner IN
    SELECT DISTINCT o FROM unnest(ARRAY[p_owner_id, v_target_owner]) AS o
    WHERE o IS NOT NULL
    ORDER BY o
  LOOP
    PERFORM pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtext('inventory_items'), pg_catalog.hashtext(v_lock_owner::text)
    );
  END LOOP;

  -- The entry and the stack it would join, locked in one statement by id: two moves that cross
  -- (A into B's stack while B goes into A's) wait for each other instead of deadlocking. Read
  -- again once locked; if its base changed meanwhile, the stack it would join is another one
  LOOP
    PERFORM 1
    FROM public.inventory_items AS i
    WHERE i.id = v_source.id
      OR (i.container_id = p_container_id
        AND i.item_ref = v_source.item_ref
        AND i.base_item_ref IS NOT DISTINCT FROM v_source.base_item_ref)
    ORDER BY i.id
    FOR UPDATE OF i;
    SELECT i.* INTO v_locked
    FROM public.inventory_items AS i
    JOIN public.containers AS c ON c.id = i.container_id
    WHERE i.id = p_item_id AND p_owner_id IN (c.character_id, c.party_id);
    v_found := FOUND;
    EXIT WHEN NOT v_found
      OR v_locked.base_item_ref IS NOT DISTINCT FROM v_source.base_item_ref;
    v_source := v_locked;
  END LOOP;
  IF NOT v_found THEN
    -- The same key, running at the same time, may have just merged this entry away
    IF p_key IS NOT NULL AND v_uid IS NOT NULL THEN
      SELECT result_id INTO v_done
      FROM private.write_operations
      WHERE user_id = v_uid AND key = p_key;
      IF FOUND AND v_done IS NOT NULL THEN
        SELECT * INTO v_row FROM public.inventory_items WHERE id = v_done;
        RETURN v_row;
      END IF;
    END IF;
    RETURN NULL;
  END IF;
  v_source := v_locked;

  SELECT character_id INTO v_source_character
  FROM public.containers WHERE id = v_source.container_id;

  IF NOT private.claim_write_operation(p_key) THEN
    -- Claimed by a call that left no answer (another function's key): the stack it would be in
    SELECT * INTO v_row
    FROM public.inventory_items
    WHERE container_id = p_container_id
      AND item_ref = v_source.item_ref
      AND base_item_ref IS NOT DISTINCT FROM v_source.base_item_ref;
    RETURN v_row;
  END IF;

  IF p_quantity IS NULL OR p_quantity < 1 OR p_quantity > v_source.quantity THEN
    RAISE EXCEPTION USING MESSAGE = 'item_quantity_conflict', ERRCODE = 'P0001';
  END IF;
  IF p_container_id = v_source.container_id THEN
    PERFORM private.remember_write_result(p_key, v_source.id);
    RETURN v_source;
  END IF;

  v_same_character := v_target_character IS NOT NULL
    AND v_target_character IS NOT DISTINCT FROM v_source_character;

  LOOP
    SELECT * INTO v_target
    FROM public.inventory_items
    WHERE container_id = p_container_id
      AND item_ref = v_source.item_ref
      AND base_item_ref IS NOT DISTINCT FROM v_source.base_item_ref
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
      PERFORM private.remember_write_result(p_key, v_row.id);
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
        INSERT INTO public.inventory_items (
          container_id, item_ref, base_item_ref, quantity, equipped
        )
        VALUES (
          p_container_id, v_source.item_ref, v_source.base_item_ref, p_quantity,
          v_same_character AND v_source.equipped
        )
        RETURNING * INTO v_row;
        UPDATE public.inventory_items
        SET quantity = v_source.quantity - p_quantity
        WHERE id = v_source.id;
      END IF;
      PERFORM private.remember_write_result(p_key, v_row.id);
      RETURN v_row;
    EXCEPTION WHEN unique_violation THEN
      -- The target stack appeared just now: merge on the next turn
    END;
  END LOOP;
  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.move_inventory_item(uuid, uuid, uuid, integer, uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.move_inventory_item(uuid, uuid, uuid, integer, uuid)
  TO authenticated, service_role;

-- Duplicate: the same function as 20261208120000_inventory_equipped.sql, copying the base too.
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

    INSERT INTO public.inventory_items (container_id, item_ref, base_item_ref, quantity, equipped)
    SELECT v_target, item_ref, base_item_ref, quantity, equipped
    FROM public.inventory_items
    WHERE container_id = r.id;
  END LOOP;

  RETURN v_id;
END;
$$;

-- 6. Choose the base of one unit
--
-- p_item_id (an entry of the owner p_owner_id, character or party) gives one unit to the stack
-- (same container, same item, base p_base_item_ref; NULL clears it). Quantity 1 and no such stack
-- yet: the entry changes in place (same id, never a new entry, so never 'item_limit'). Otherwise
-- one unit goes to that stack (merged when it exists, a new entry when not) and the rest stays,
-- no longer equipped: the unit keeps `equipped`. The answer is the stack the unit is in now, or
-- null when the entry isn't this owner's or the caller can't write it. A repeated key returns the
-- row the first call answered, even when the entry it started from is gone.
-- SECURITY INVOKER: RLS and the limits apply.

CREATE OR REPLACE FUNCTION public.set_inventory_item_base(
  p_owner_id uuid,
  p_item_id uuid,
  p_base_item_ref text,
  p_key uuid
)
RETURNS public.inventory_items
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_done uuid;
  v_source public.inventory_items;
  v_target public.inventory_items;
  v_row public.inventory_items;
  v_locked public.inventory_items;
  v_found boolean;
BEGIN
  -- A replay: the row the first call answered
  IF p_key IS NOT NULL AND v_uid IS NOT NULL THEN
    SELECT result_id INTO v_done
    FROM private.write_operations
    WHERE user_id = v_uid AND key = p_key;
    IF FOUND THEN
      SELECT * INTO v_row FROM public.inventory_items WHERE id = v_done;
      RETURN v_row;
    END IF;
  END IF;

  SELECT i.* INTO v_source
  FROM public.inventory_items AS i
  JOIN public.containers AS c ON c.id = i.container_id
  WHERE i.id = p_item_id AND p_owner_id IN (c.character_id, c.party_id);
  v_found := FOUND;
  -- The owner's lock first, the one the limit trigger takes: a row lock taken before it could
  -- wait on an add that holds it and wants that row
  IF v_found THEN
    PERFORM pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtext('inventory_items'), pg_catalog.hashtext(p_owner_id::text)
    );
  END IF;
  -- The entry and the stack it would join, locked in one statement by id: two calls that cross
  -- (A to B's base while B goes to A's, in one container) wait for each other instead of
  -- deadlocking. Read again once locked; if it moved meanwhile, the stack is another one
  WHILE v_found LOOP
    PERFORM 1
    FROM public.inventory_items AS i
    WHERE i.id = v_source.id
      OR (i.container_id = v_source.container_id
        AND i.item_ref = v_source.item_ref
        AND i.base_item_ref IS NOT DISTINCT FROM p_base_item_ref)
    ORDER BY i.id
    FOR UPDATE OF i;
    SELECT i.* INTO v_locked
    FROM public.inventory_items AS i
    JOIN public.containers AS c ON c.id = i.container_id
    WHERE i.id = p_item_id AND p_owner_id IN (c.character_id, c.party_id);
    v_found := FOUND;
    EXIT WHEN v_found AND v_locked.container_id = v_source.container_id;
    v_source := v_locked;
  END LOOP;
  v_source := v_locked;
  IF NOT v_found THEN
    -- The same key, running at the same time, may have just merged this entry away
    IF p_key IS NOT NULL AND v_uid IS NOT NULL THEN
      SELECT result_id INTO v_done
      FROM private.write_operations
      WHERE user_id = v_uid AND key = p_key;
      IF FOUND THEN
        SELECT * INTO v_row FROM public.inventory_items WHERE id = v_done;
      END IF;
    END IF;
    RETURN v_row;
  END IF;

  IF NOT private.claim_write_operation(p_key) THEN
    SELECT result_id INTO v_done
    FROM private.write_operations
    WHERE user_id = v_uid AND key = p_key;
    SELECT * INTO v_row FROM public.inventory_items WHERE id = v_done;
    RETURN v_row;
  END IF;

  IF v_source.base_item_ref IS NOT DISTINCT FROM p_base_item_ref THEN
    v_row := v_source;
  ELSE
    LOOP
      SELECT * INTO v_target
      FROM public.inventory_items
      WHERE container_id = v_source.container_id
        AND item_ref = v_source.item_ref
        AND base_item_ref IS NOT DISTINCT FROM p_base_item_ref
      FOR UPDATE;

      IF FOUND THEN
        IF v_target.quantity >= 9999 THEN
          RAISE EXCEPTION USING MESSAGE = 'item_quantity_limit', ERRCODE = 'P0001';
        END IF;
        UPDATE public.inventory_items
        SET quantity = v_target.quantity + 1,
            equipped = v_target.equipped OR v_source.equipped
        WHERE id = v_target.id
        RETURNING * INTO v_row;
        IF v_source.quantity = 1 THEN
          DELETE FROM public.inventory_items WHERE id = v_source.id;
        ELSE
          UPDATE public.inventory_items
          SET quantity = v_source.quantity - 1, equipped = false
          WHERE id = v_source.id;
        END IF;
        EXIT;
      END IF;

      BEGIN
        IF v_source.quantity = 1 THEN
          PERFORM pg_catalog.set_config('rpg_world.inventory_base_item', v_source.id::text, true);
          UPDATE public.inventory_items
          SET base_item_ref = p_base_item_ref
          WHERE id = v_source.id
          RETURNING * INTO v_row;
          PERFORM pg_catalog.set_config('rpg_world.inventory_base_item', '', true);
        ELSE
          INSERT INTO public.inventory_items (
            container_id, item_ref, base_item_ref, quantity, equipped
          )
          VALUES (
            v_source.container_id, v_source.item_ref, p_base_item_ref, 1, v_source.equipped
          )
          RETURNING * INTO v_row;
          UPDATE public.inventory_items
          SET quantity = v_source.quantity - 1, equipped = false
          WHERE id = v_source.id;
        END IF;
        EXIT;
      EXCEPTION WHEN unique_violation THEN
        -- The target stack appeared just now: merge on the next turn
      END;
    END LOOP;
  END IF;

  IF p_key IS NOT NULL AND v_uid IS NOT NULL THEN
    UPDATE private.write_operations
    SET result_id = v_row.id
    WHERE user_id = v_uid AND key = p_key;
  END IF;
  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.set_inventory_item_base(uuid, uuid, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_inventory_item_base(uuid, uuid, text, uuid)
  TO authenticated, service_role;
