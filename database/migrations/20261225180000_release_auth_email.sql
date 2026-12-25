-- Devolve a vaga que o claim_auth_email reservou, para quando o e-mail não saiu: gerar o link ou
-- enviar falhou depois da reserva. Sem isto a pessoa via o erro, tentava de novo e, por um minuto,
-- recebia a resposta de sucesso sem e-mail nenhum. Só adiciona: nada do que existe muda.
--
-- Apaga a linha da conta e do tipo; o próximo claim_auth_email a cria de novo. Não devolve nada,
-- nem diz se havia conta, para a resposta continuar igual nos dois casos. SECURITY DEFINER pelo
-- mesmo motivo do claim: o service_role não lê auth.users.
CREATE FUNCTION public.release_auth_email(p_email text, p_kind text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  DELETE FROM public.auth_email_throttle AS t
  USING auth.users AS u
  WHERE u.email = lower(trim(p_email))
    AND u.is_sso_user = false
    AND t.user_id = u.id
    AND t.kind = p_kind;
$$;

REVOKE ALL ON FUNCTION public.release_auth_email(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_auth_email(text, text) TO service_role;
