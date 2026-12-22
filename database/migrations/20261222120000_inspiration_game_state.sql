-- Inspiração: a ficha passa a guardar se o personagem a tem (system_data.inspiration). Ganhar e
-- gastar é estado de jogo, como os testes contra a morte: deixa de contar para a revisão da ficha
-- (private.character_sheet_fields, do trigger trg_characters_revision).
--
-- Nenhuma linha é reescrita. O resto da função é igual ao de 20261115132914_hit_dice_spent.sql.
CREATE OR REPLACE FUNCTION private.character_sheet_fields(p_row public.characters)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  WITH sd AS (
    SELECT CASE WHEN jsonb_typeof(p_row.system_data) = 'object'
      THEN p_row.system_data ELSE '{}'::jsonb END AS v
  )
  SELECT (
    to_jsonb(p_row)
      - ARRAY['hp_current', 'avatar_url', 'sheet_background_url', 'updated_at', 'revision',
        'row_version', 'system_data']
  ) || jsonb_build_object('system_data', (
    SELECT (sd.v - ARRAY['hpTemp', 'deathSaves', 'inspiration', 'spellSlots', 'spellPoints',
      'hitDice', 'resources'])
      || jsonb_build_object(
        'spellSlots', (
          SELECT jsonb_object_agg(e.key, CASE WHEN jsonb_typeof(e.value) = 'object'
            THEN e.value - 'used' ELSE e.value END)
          FROM jsonb_each(CASE WHEN jsonb_typeof(sd.v -> 'spellSlots') = 'object'
            THEN sd.v -> 'spellSlots' ELSE '{}'::jsonb END) AS e
        ),
        'spellPoints', CASE WHEN jsonb_typeof(sd.v -> 'spellPoints') = 'object'
          THEN (sd.v -> 'spellPoints') - 'current' ELSE sd.v -> 'spellPoints' END,
        -- O dado: o do formato novo se for um dos quatro, senão o do fim do total antigo
        -- ("5d10" -> "d10"). Sem dado reconhecido, um objeto vazio nos dois formatos.
        'hitDice', CASE WHEN jsonb_typeof(sd.v -> 'hitDice') = 'object'
          THEN jsonb_strip_nulls(jsonb_build_object('die', COALESCE(
            CASE WHEN sd.v #>> '{hitDice,die}' IN ('d6', 'd8', 'd10', 'd12')
              THEN sd.v #>> '{hitDice,die}' END,
            substring(sd.v #>> '{hitDice,total}' FROM '(d6|d8|d10|d12)$')
          )))
          ELSE sd.v -> 'hitDice' END,
        'resources', (
          SELECT jsonb_object_agg(e.key, CASE WHEN jsonb_typeof(e.value) = 'object'
            THEN e.value - 'used' ELSE e.value END)
          FROM jsonb_each(CASE WHEN jsonb_typeof(sd.v -> 'resources') = 'object'
            THEN sd.v -> 'resources' ELSE '{}'::jsonb END) AS e
          WHERE jsonb_typeof(e.value) <> 'object' OR e.value - 'used' <> '{}'::jsonb
        )
      )
    FROM sd
  ));
$$;
