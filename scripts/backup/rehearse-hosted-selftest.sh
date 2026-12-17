#!/usr/bin/env bash
# Tests rehearse-hosted.sh without a hosted project: a disposable stack on this computer stands in for
# it. Proves that it refuses the wrong targets, passes a good restore, fails a broken one, and never
# shows an address or a key. Takes a few minutes; like rehearse.sh, don't run it along with the e2e.
# Usage: scripts/backup/rehearse-hosted-selftest.sh
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
# shellcheck source=scripts/backup/lib.sh
source "$here/lib.sh"
cd "$repo"

work="$(mktemp -d)"
trap 'stop_stacks; rm -rf "$work"' EXIT
output="$work/output"

rehearse() { # <address>, with the stand-in's keys; what it prints goes to $output
  REHEARSAL_LOCAL_STAND_IN=yes NEW_DB_URL="$TARGET_URL" \
    with_keys target scripts/backup/rehearse-hosted.sh "$1" >"$output" 2>&1 </dev/null
}
# A refusal comes before anything is built, so it writes no report
refused() { # <what is tested> <what the refusal says> <command...>
  local what="$1" reason="$2"
  shift 2
  if "$@"; then die "should have refused: $what"; fi
  grep -q "$reason" "$output" || { cat "$output" >&2; die "refused for another reason: $what"; }
  ! grep -q '^Report: ' "$output" || die "went too far: $what"
  no_secrets "$output"
  echo "  ok  refused: $what"
}
no_secrets() { # <file>
  local secret
  with_keys target env | sed -nE 's/^SUPABASE_(ANON|SERVICE_ROLE)_KEY=//p' >"$work/secrets"
  [ "$(grep -c . "$work/secrets")" = 2 ] || die "couldn't read the keys of the stand-in"
  printf '%s\n' "$TARGET_URL" "$TARGET_ADDRESS" 127.0.0.1:58432 synthetic-only-1 example.test >>"$work/secrets"
  while read -r secret; do
    ! grep -qF -- "$secret" "$1" || die "a secret or an address showed up in $(basename "$1")"
  done <"$work/secrets"
}
expect() { # <passou|FALHOU> <checks that must have failed, by their label…>
  local result="$1" label report
  shift
  report="$(sed -n 's/^Report: //p' "$output")"
  [ -s "$report" ] || { cat "$output" >&2; die "there is no report"; }
  no_secrets "$output"
  no_secrets "$report"
  cp "$report" "$work/report"
  rm "$report" # only the real rehearsal leaves one
  grep -q "^\*\*Resultado: $result\*\*" "$work/report" || { cat "$output" "$work/report" >&2; die "the result should be $result"; }
  for label in "$@"; do
    grep -F "| $label" "$work/report" | grep -qF '**FALHOU**' || { cat "$work/report" >&2; die "should have failed: $label"; }
  done
  [ "$(grep -c '| \*\*FALHOU\*\* |' "$work/report")" = $# ] || { cat "$output" "$work/report" >&2; die "another check failed too"; }
}
new_target() {
  stop_stacks
  make_stack target
  # As in a hosted project: e-mail confirmation on, and objects that come with the project
  sed -i 's/^enable_confirmations = false/enable_confirmations = true/' "$work/target/supabase/config.toml"
  start_stack target
  on_target 'CREATE FUNCTION public.rls_auto_enable() RETURNS event_trigger LANGUAGE plpgsql AS $$ BEGIN END $$;
    CREATE EVENT TRIGGER ensure_rls ON ddl_command_end EXECUTE FUNCTION public.rls_auto_enable()'
  # Another version of Supabase: an internal table the source has is missing
  PSQL_URL="${TARGET_URL/postgres:/supabase_admin:}" query 'DROP TABLE storage.iceberg_tables'
}
on_target() { PSQL_URL="$TARGET_URL" query "$1"; }

new_target
refused "another address in the command" "stand-in mode only takes" rehearse 127.0.0.1:54421
not_the_same_project() {
  NEW_DB_URL=postgresql://postgres:x@db.aaaaaaaaaaaaaaaaaaaa.supabase.co:5432/postgres \
    SUPABASE_URL=https://bbbbbbbbbbbbbbbbbbbb.supabase.co SUPABASE_ANON_KEY=sb_publishable_x \
    SUPABASE_SERVICE_ROLE_KEY=sb_secret_x \
    scripts/backup/rehearse-hosted.sh bbbbbbbbbbbbbbbbbbbb.supabase.co >"$output" 2>&1 </dev/null
}
refused "a database and an API of two projects" "not of the same project" not_the_same_project
on_target 'CREATE TABLE public.in_use ()'
refused "a target with a table" "already has" rehearse "$TARGET_ADDRESS"
on_target 'DROP TABLE public.in_use'
on_target "INSERT INTO auth.users (id, email) VALUES (gen_random_uuid(), 'someone@example.test')"
refused "a target with an account" "already has" rehearse "$TARGET_ADDRESS"
on_target 'DELETE FROM auth.users'
on_target "INSERT INTO storage.buckets (id, name) VALUES ('in-use', 'in-use')"
refused "a target with a bucket" "already has" rehearse "$TARGET_ADDRESS"
PSQL_URL="$TARGET_URL" run_psql "$here" --quiet --set ON_ERROR_STOP=1 --single-transaction \
  --command "SET LOCAL storage.allow_delete_query = 'true'" --command 'DELETE FROM storage.buckets'

echo "A restore that stops halfway…"
on_target 'CREATE SCHEMA private; CREATE TABLE private.write_operations ()'
if rehearse "$TARGET_ADDRESS"; then die "a restore that stopped was reported as good"; fi
expect FALHOU 'Banco restaurado'
on_target 'DROP SCHEMA private CASCADE'
[ "$(on_target "$CONTENT_SQL")" = 0 ] || die "a restore that stopped left something behind"
echo "  ok  reported, and nothing was left in the target"

echo "A good restore…"
rehearse "$TARGET_ADDRESS" || { cat "$output" >&2; die "the rehearsal should have passed"; }
expect passou
cat "$work/report"
echo "  ok  passed"
refused "a target that was already restored" "already has" rehearse "$TARGET_ADDRESS"

echo "A restore without one policy…"
new_target
export REHEARSAL_TAMPER_SQL='DROP POLICY party_channel_listen ON realtime.messages'
if rehearse "$TARGET_ADDRESS"; then die "a missing policy was reported as good"; fi
expect FALHOU 'Gatilhos e políticas do app em' 'Quem é da mesa assina'
echo "  ok  reported"

echo "A restore with everything a little wrong…"
new_target
export REHEARSAL_TAMPER_SQL="DROP TRIGGER on_auth_user_created ON auth.users;
  CREATE POLICY anyone ON storage.objects TO authenticated USING (true) WITH CHECK (true);
  CREATE POLICY anyone ON realtime.messages FOR SELECT USING (true);
  ALTER TABLE public.characters DISABLE ROW LEVEL SECURITY;
  UPDATE public.profile SET full_name = 'changed';
  DELETE FROM supabase_migrations.schema_migrations WHERE version = '20260226000000'"
if rehearse "$TARGET_ADDRESS"; then die "a broken restore was reported as good"; fi
expect FALHOU 'Tabelas, funções' 'Gatilhos e políticas do app em' 'Dados do app' 'Histórico igual' \
  'Conta nova ganha perfil' 'Cada pessoa só envia' 'Ninguém lê nem muda' 'Quem não é da mesa'
echo "  ok  reported, check by check"
echo "Self-test passed."
