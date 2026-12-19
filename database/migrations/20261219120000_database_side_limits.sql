-- Limites no banco para o que o app já limita na API.
--
-- Ordem de deploy: esta migration tem de ser aplicada depois de 20261217120000_inventory_item_base.sql
-- (#447) e de 20261218090000 (#458); o `supabase db push` recusa uma migration mais antiga que a
-- última aplicada, por isso o timestamp fica 20261219.
--
-- Quem está logado fala com o PostgREST direto (a chave publicável e o JWT são públicos) e pulava
-- as checagens da API: um username com caracteres parecidos com outros, uma foto que aponta para
-- qualquer endereço (um rastreador, o arquivo de outra pessoa) e textos de qualquer tamanho. Esta
-- migration repete no banco as regras que a API já tem, sem criar regra nova: o que a API aceita
-- o banco aceita.
--
-- Por que gatilhos e não CHECK ... NOT VALID: um CHECK, mesmo NOT VALID, vale em todo UPDATE de uma
-- linha, e o app salva a ficha inteira a cada edição. Uma linha antiga que já viole a regra (não dá
-- para conferir a produção daqui) faria TODO salvamento dela falhar, inclusive os de outros campos.
-- O gatilho confere uma coluna só quando ela MUDA (ou na linha nova): a linha antiga continua
-- editável nos outros campos, e o valor ruim só some quando a pessoa o troca por um bom.
-- Quando as consultas abaixo derem zero, um PR seguinte pode trocar os gatilhos por CHECK
-- (ADD ... NOT VALID, VALIDATE CONSTRAINT, DROP TRIGGER). Nada aqui faz VALIDATE.
--
-- Só vale para quem fala com a API de dados como pessoa (os papéis authenticated e anon). O servidor
-- com a chave de serviço, as funções SECURITY DEFINER, o seed e as migrations rodam como outro papel
-- e seguem livres: são código nosso, que já passou pela API.
--
-- Consultas para contar as linhas que hoje violam (somente leitura; rodar na produção antes do PR
-- que troca os gatilhos por CHECK):
--
--   SELECT count(*) FROM public.profile WHERE username !~ '^[a-z0-9_]{3,30}$';
--   SELECT count(*) FROM public.profile WHERE char_length(full_name) > 100;
--   SELECT count(*) FROM public.characters WHERE char_length(name) > 100;
--   SELECT count(*) FROM public.character_lore WHERE
--     greatest(char_length(age), char_length(height), char_length(weight), char_length(eyes),
--              char_length(skin), char_length(hair)) > 200
--     OR greatest(char_length(personality_traits), char_length(ideals), char_length(bonds),
--                 char_length(flaws), char_length(backstory), char_length(allies_and_enemies),
--                 char_length(organizations), char_length(treasure)) > 20000;
--   SELECT count(*) FROM public.profile
--     WHERE avatar_url IS NOT NULL
--       AND NOT private.asset_url_ok(avatar_url, 'profile', id, NULL)
--       AND avatar_url !~ '^https://lh[0-9]+\.googleusercontent\.com/';
--   SELECT count(*) FROM public.characters
--     WHERE (avatar_url IS NOT NULL
--            AND NOT private.asset_url_ok(avatar_url, 'character_avatar', owner_id, id))
--        OR (sheet_background_url IS NOT NULL
--            AND NOT private.asset_url_ok(sheet_background_url, 'character_background', owner_id, id));
--
-- Imagens, o que fica em aberto: o banco não sabe o endereço do Storage de cada ambiente, então a
-- origem é uma lista fixa (images.rpgworldapp.com, o /api/images do próprio domínio, localhost) e o
-- resto da URL é a forma exata do envio: /avatars/<dono>/<arquivo do dono>. Um /api/images de OUTRO
-- domínio (uma prévia na vercel.app, um host de LAN no desenvolvimento) é recusado até entrar na
-- lista aqui. Fechar mais exigiria saber o host por ambiente.

-- 1. Conferência pura do endereço de um arquivo nosso (sem tabela, sem efeito colateral)
CREATE FUNCTION private.asset_url_ok(p_url text, p_kind text, p_owner uuid, p_entity uuid)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = ''
AS $$
  SELECT p_url ~ (
    '^(https://images\.rpgworldapp\.com'
    || '|https://([a-z0-9-]+\.)*rpgworldapp\.com/api/images'
    || '|https?://(localhost|127\.0\.0\.1)(:[0-9]{1,5})?/api/images)'
    || '/avatars/' || p_owner::text || '/'
    || CASE p_kind
         -- UploadAvatarUseCase: <dono>/avatar-<versão>.<tipo>
         WHEN 'profile' THEN 'avatar-[a-z0-9]+'
         -- UploadCharacterAvatarUseCase: <dono>/characters/<ficha>-<versão>[-avatar].<tipo>
         WHEN 'character_avatar' THEN 'characters/' || p_entity::text || '-[a-z0-9]+(-avatar)?'
         -- UploadSheetBackgroundUseCase: <dono>/characters/<ficha>-background-<versão>.<tipo>
         WHEN 'character_background' THEN 'characters/' || p_entity::text || '-background-[a-z0-9]+'
         ELSE '(?!)'
       END
    || '\.(jpeg|png|webp)$'
  );
$$;

REVOKE ALL ON FUNCTION private.asset_url_ok(text, text, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.asset_url_ok(text, text, uuid, uuid)
  TO authenticated, service_role;

-- 2. Perfil: username, nome e foto
--
-- SECURITY INVOKER: current_user é o papel da chamada.
CREATE FUNCTION private.limit_profile_writes()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  prior public.profile;
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  -- INSERT ... ON CONFLICT passa por aqui antes de conflitar: se a linha já existe, o que vale
  -- para "mudou" é o valor que ela já tem
  IF TG_OP = 'UPDATE' THEN
    prior := OLD;
  ELSE
    SELECT * INTO prior FROM public.profile WHERE id = NEW.id;
  END IF;

  -- USERNAME_PATTERN (shared/auth/username-policy.ts); o gerado (corvo_dourado_4821) passa
  IF NEW.username IS DISTINCT FROM prior.username AND NEW.username !~ '^[a-z0-9_]{3,30}$' THEN
    RAISE EXCEPTION 'profile.username does not follow the username rule'
      USING ERRCODE = '23514', CONSTRAINT = 'profile_username_rule';
  END IF;

  IF NEW.full_name IS DISTINCT FROM prior.full_name AND char_length(NEW.full_name) > 100 THEN
    -- The first login creates the profile with the name the provider sent: cut it, as
    -- handle_new_user does, instead of blocking the entry
    IF TG_OP = 'INSERT' THEN
      NEW.full_name := left(NEW.full_name, 100);
    ELSE
      RAISE EXCEPTION 'profile.full_name is longer than 100 characters'
        USING ERRCODE = '23514', CONSTRAINT = 'profile_full_name_length';
    END IF;
  END IF;

  IF NEW.avatar_url IS DISTINCT FROM prior.avatar_url AND NEW.avatar_url IS NOT NULL
     AND NOT private.asset_url_ok(NEW.avatar_url, 'profile', NEW.id, NULL) THEN
    IF TG_OP = 'INSERT' THEN
      -- O perfil também nasce no primeiro login (a foto do Google, vinda dos metadados da conta,
      -- que quem se cadastra por e-mail escreve): uma foto que não é nossa deixa o perfil sem
      -- foto em vez de impedir a entrada
      IF NEW.avatar_url !~ '^https://lh[0-9]+\.googleusercontent\.com/' THEN
        NEW.avatar_url := NULL;
      END IF;
    ELSE
      -- UpdateProfileUseCase: vazio, a que já tem, ou um envio desta conta
      RAISE EXCEPTION 'profile.avatar_url is not an upload of this account'
        USING ERRCODE = '23514', CONSTRAINT = 'profile_avatar_url_origin';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.limit_profile_writes() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_profile_limits
  BEFORE INSERT OR UPDATE OF username, full_name, avatar_url ON public.profile
  FOR EACH ROW
  EXECUTE FUNCTION private.limit_profile_writes();

-- O cadastro copia a foto dos metadados da conta, e quem se cadastra por e-mail escreve esses
-- metadados: só a foto do Google (a única entrada por provedor) passa, o resto fica sem foto.
-- O gatilho acima não vê esta função (ela roda como dona), por isso o filtro é aqui.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profile (id, avatar_url, full_name)
  VALUES (
    NEW.id,
    CASE
      WHEN NEW.raw_user_meta_data->>'avatar_url' ~ '^https://lh[0-9]+\.googleusercontent\.com/'
      THEN NEW.raw_user_meta_data->>'avatar_url'
    END,
    left(NEW.raw_user_meta_data->>'full_name', 100)
  );
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- 3. Ficha: nome, foto e fundo
CREATE FUNCTION private.limit_character_writes()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  prior public.characters;
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  -- O app salva com upsert: o INSERT passa por aqui mesmo quando a linha já existe (e o RLS faz a
  -- linha de outra pessoa não aparecer, então para ela vale a regra de linha nova)
  IF TG_OP = 'UPDATE' THEN
    prior := OLD;
  ELSE
    SELECT * INTO prior FROM public.characters WHERE id = NEW.id;
  END IF;

  IF NEW.name IS DISTINCT FROM prior.name AND char_length(NEW.name) > 100 THEN
    RAISE EXCEPTION 'characters.name is longer than 100 characters'
      USING ERRCODE = '23514', CONSTRAINT = 'characters_name_length';
  END IF;

  -- UpdateCharacterUseCase: vazio, a que já tem, ou um envio do dono para esta ficha
  IF NEW.avatar_url IS DISTINCT FROM prior.avatar_url AND NEW.avatar_url IS NOT NULL
     AND NOT private.asset_url_ok(NEW.avatar_url, 'character_avatar', NEW.owner_id, NEW.id) THEN
    RAISE EXCEPTION 'characters.avatar_url is not an upload of the owner for this character'
      USING ERRCODE = '23514', CONSTRAINT = 'characters_avatar_url_origin';
  END IF;

  IF NEW.sheet_background_url IS DISTINCT FROM prior.sheet_background_url
     AND NEW.sheet_background_url IS NOT NULL
     AND NOT private.asset_url_ok(
       NEW.sheet_background_url, 'character_background', NEW.owner_id, NEW.id
     ) THEN
    RAISE EXCEPTION 'characters.sheet_background_url is not an upload of the owner for this character'
      USING ERRCODE = '23514', CONSTRAINT = 'characters_sheet_background_url_origin';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.limit_character_writes() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_characters_limits
  BEFORE INSERT OR UPDATE OF name, avatar_url, sheet_background_url, owner_id ON public.characters
  FOR EACH ROW
  EXECUTE FUNCTION private.limit_character_writes();

-- 4. Lore: 200 caracteres nos campos curtos e 20.000 nos longos (lore.schemas.ts)
CREATE FUNCTION private.limit_lore_writes()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  prior jsonb;
  column_name text;
  max_length int;
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    prior := to_jsonb(OLD);
  ELSE
    SELECT to_jsonb(l) INTO prior FROM public.character_lore AS l
    WHERE l.character_id = NEW.character_id;
  END IF;

  FOREACH column_name IN ARRAY ARRAY[
    'age', 'height', 'weight', 'eyes', 'skin', 'hair',
    'personality_traits', 'ideals', 'bonds', 'flaws', 'backstory', 'allies_and_enemies',
    'organizations', 'treasure'
  ] LOOP
    max_length := CASE WHEN column_name IN ('age', 'height', 'weight', 'eyes', 'skin', 'hair')
                       THEN 200 ELSE 20000 END;
    -- A copy of a value this person already stores (duplicate_character copies the lore with an
    -- INSERT ... SELECT, and an old row may be over the limit) is not a new oversized value: it
    -- can only be a value the owner's own rows, which RLS shows, already have
    IF to_jsonb(NEW) ->> column_name IS DISTINCT FROM prior ->> column_name
       AND char_length(to_jsonb(NEW) ->> column_name) > max_length
       AND NOT (
         TG_OP = 'INSERT' AND EXISTS (
           SELECT 1 FROM public.character_lore AS l
           WHERE to_jsonb(l) ->> column_name = to_jsonb(NEW) ->> column_name
         )
       ) THEN
      RAISE EXCEPTION 'character_lore.% is longer than % characters', column_name, max_length
        USING ERRCODE = '23514', CONSTRAINT = 'character_lore_length';
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.limit_lore_writes() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_character_lore_limits
  BEFORE INSERT OR UPDATE ON public.character_lore
  FOR EACH ROW
  EXECUTE FUNCTION private.limit_lore_writes();

-- 5. Arquivos órfãos: só uma linha DO DONO da pasta poupa o arquivo
--
-- Antes, uma linha de qualquer pessoa que citasse o arquivo o poupava para sempre: uma segunda
-- conta mantinha vivo, de graça, o que a primeira enviou. Agora a pasta (o primeiro segmento do
-- caminho, o id de quem enviou) tem de ser o id do perfil, ou o dono da ficha que cita o arquivo.
--
-- A imagem da mesa fica como está: citada por qualquer mesa, o arquivo é poupado. O CHECK
-- parties_image_url_check já obriga a pasta a ser o gm_id da própria linha, então não há o que
-- comparar; se o mestre sai, a imagem é limpa na hora (clear_party_image_without_gm), o arquivo
-- vira órfão e é recolhido por aqui. Na dúvida o arquivo fica.
--
-- Parte da versão de 20261107010000_character_sheet_background.sql; muda só o dono nas duas
-- primeiras tabelas.
CREATE OR REPLACE FUNCTION public.orphan_avatar_objects(min_age INTERVAL DEFAULT INTERVAL '1 day')
RETURNS SETOF TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT o.name
  FROM storage.objects AS o
  CROSS JOIN LATERAL (
    SELECT regexp_replace(o.name, '(\.[^./]+)$', '-avatar\1') AS name
  ) AS avatar
  WHERE o.bucket_id = 'avatars'
    AND o.created_at < now() - min_age
    AND NOT EXISTS (
      SELECT 1 FROM public.profile AS p
      WHERE right(p.avatar_url, char_length('/avatars/' || o.name)) = '/avatars/' || o.name
        AND (storage.foldername(o.name))[1] = p.id::text
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.characters AS c
      WHERE (storage.foldername(o.name))[1] = c.owner_id::text
        AND (
          right(c.avatar_url, char_length('/avatars/' || o.name)) = '/avatars/' || o.name
          OR right(c.avatar_url, char_length('/avatars/' || avatar.name)) = '/avatars/' || avatar.name
          OR right(c.sheet_background_url, char_length('/avatars/' || o.name)) = '/avatars/' || o.name
        )
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.parties AS pa
      WHERE right(pa.image_url, char_length('/avatars/' || o.name)) = '/avatars/' || o.name
    )
    AND NOT EXISTS (
      SELECT 1 FROM storage.objects AS recent
      WHERE recent.bucket_id = 'avatars'
        AND recent.name = avatar.name
        AND recent.created_at >= now() - min_age
    )
  ORDER BY o.created_at;
$$;
