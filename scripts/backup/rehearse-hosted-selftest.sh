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
storage=supabase_storage_rpgw-backup-target
trap 'docker unpause "$storage" >/dev/null 2>&1 || true; remove_containers; stop_stacks; rm -rf "$work"' EXIT
export BACKUP_RUN="selftest-$$" # of what this script itself leaves running; each rehearsal has its own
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
on_target 'DROP TABLE public.in_use; CREATE SCHEMA theirs; CREATE TABLE theirs.in_use ()'
refused "a target with a table in another schema" "already has" rehearse "$TARGET_ADDRESS"
on_target 'DROP SCHEMA theirs CASCADE; CREATE SCHEMA supabase_migrations;
  CREATE TABLE supabase_migrations.schema_migrations (version text)'
on_target "INSERT INTO supabase_migrations.schema_migrations VALUES ('20260226000000')"
refused "a target with migrations" "already has" rehearse "$TARGET_ADDRESS"
on_target 'DROP SCHEMA supabase_migrations CASCADE'
on_target "INSERT INTO auth.users (id, email) VALUES (gen_random_uuid(), 'someone@example.test')"
refused "a target with an account" "already has" rehearse "$TARGET_ADDRESS"
on_target 'DELETE FROM auth.users'
on_target "INSERT INTO storage.buckets (id, name) VALUES ('in-use', 'in-use')"
refused "a target with a bucket" "already has" rehearse "$TARGET_ADDRESS"
PSQL_URL="$TARGET_URL" run_psql "$here" --quiet --set ON_ERROR_STOP=1 --single-transaction \
  --command "SET LOCAL storage.allow_delete_query = 'true'" --command 'DELETE FROM storage.buckets'

echo "A restore that stops halfway…"
on_target 'CREATE TYPE public.rpg_system AS ENUM ()' # one of ours, in the way
if rehearse "$TARGET_ADDRESS"; then die "a restore that stopped was reported as good"; fi
expect FALHOU 'Banco restaurado'
on_target 'DROP TYPE public.rpg_system'
[ "$(on_target "$CONTENT_SQL")" = 0 ] || die "a restore that stopped left something behind"
echo "  ok  reported, and nothing was left in the target"

# Somebody else uses realtime.messages, so the restore waits almost at its end, with everything written
# and nothing committed. A psql left behind would commit as soon as the table is free.
hold_restore() {
  PSQL_URL="$TARGET_URL" run_psql "$here" --quiet --command \
    'BEGIN; LOCK TABLE realtime.messages IN ACCESS SHARE MODE; SELECT pg_sleep(600)' >/dev/null 2>&1 &
  wait_for "SELECT count(*) > 0 FROM pg_locks WHERE relation = 'realtime.messages'::regclass AND mode = 'AccessShareLock' AND granted"
}
wait_for() { # <sql that answers t>
  local attempt
  for attempt in {1..240}; do
    [ "$(on_target "$1")" != t ] || return 0
    sleep 0.5
  done
  die "waited too long for: $1"
}
nothing_left() {
  local others
  others="$(docker ps --all --quiet --filter label=rpgw-backup-run | wc -l)"
  [ "$others" = 1 ] || die "expected only the container that holds the table, found $others"
  # Frees the table: ending the client alone would leave the sleep, and the lock, in the server
  on_target "SELECT pg_terminate_backend(pid) FROM pg_stat_activity
    WHERE query LIKE '%pg_sleep(600)%' AND pid <> pg_backend_pid()" >/dev/null
  remove_containers
  wait_for "SELECT NOT EXISTS (SELECT 1 FROM pg_stat_activity WHERE application_name = 'psql' AND pid <> pg_backend_pid())"
  [ "$(on_target "$CONTENT_SQL")" = 0 ] || die "a restore that was stopped wrote to the target"
}

echo "A restore that takes too long…"
# Both ways to stop it: from this computer (the psql has no limit that matters), and inside the container
for limits in "15 300" "300 15"; do
  hold_restore
  if REHEARSAL_LIMITS="$limits" rehearse "$TARGET_ADDRESS"; then die "a restore that never ended was reported as good"; fi
  grep -q 'did not finish in time' "$output" || { cat "$output" >&2; die "it stopped for another reason"; }
  expect FALHOU 'Banco restaurado'
  nothing_left
done
echo "  ok  reported, no container left and nothing written"

echo "Ctrl-C during the restore…"
hold_restore
set -m # its own process group, as in a terminal
rehearse "$TARGET_ADDRESS" &
rehearsal=$!
set +m
wait_for "SELECT count(*) > 0 FROM pg_locks WHERE relation = 'realtime.messages'::regclass AND NOT granted"
kill -INT -- "-$rehearsal"
if wait "$rehearsal"; then die "an interrupted rehearsal was reported as good"; fi
expect FALHOU 'Banco restaurado'
nothing_left
[ -z "$(docker ps --all --quiet --filter name=rpgw-backup-source)" ] || die "the source stack was left running"
echo "  ok  reported, no container left and nothing written"

echo "A good restore…"
rehearse "$TARGET_ADDRESS" || { cat "$output" >&2; die "the rehearsal should have passed"; }
expect passou
cat "$work/report"
echo "  ok  passed"
refused "a target that was already restored" "already has" rehearse "$TARGET_ADDRESS"

echo "A Storage upload that takes too long…"
# The restore waits for the table while Storage stops answering; then the upload never ends. timeout
# must end the whole step: a node left behind would send the files when Storage answers again.
new_target
hold_restore
REHEARSAL_LIMITS="45 300" rehearse "$TARGET_ADDRESS" &
rehearsal=$!
wait_for "SELECT count(*) > 0 FROM pg_locks WHERE relation = 'realtime.messages'::regclass AND NOT granted"
docker pause "$storage" >/dev/null
on_target "SELECT pg_terminate_backend(pid) FROM pg_stat_activity
  WHERE query LIKE '%pg_sleep(600)%' AND pid <> pg_backend_pid()" >/dev/null
remove_containers
uploads() { pgrep -f 'scripts/backup/storage-objects\.ts restore' || true; }
for attempt in {1..240}; do
  ! grep -q 'did not finish in time' "$output" || break
  [ "$attempt" != 240 ] || { cat "$output" >&2; die "the upload did not time out"; }
  sleep 0.5
done
# timeout has returned, and run_limited has killed what was left of the step: give it a moment to go
for attempt in {1..20}; do
  [ -n "$(uploads)" ] || break
  [ "$attempt" != 20 ] || { ps -o pid,pgid,args -p "$(uploads | paste -sd,)" >&2; die "the upload went on after its time ran out"; }
  sleep 0.5
done
docker unpause "$storage" >/dev/null
if wait "$rehearsal"; then die "an upload that never ended was reported as good"; fi
expect FALHOU 'Imagens enviadas' 'Imagem restaurada é servida'
echo "  ok  reported, and nothing went on uploading"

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
