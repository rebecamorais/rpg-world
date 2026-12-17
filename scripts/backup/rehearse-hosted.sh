#!/usr/bin/env bash
# Rehearses the restore into a disposable HOSTED project: builds a source stack on this computer with
# invented data only, dumps it, restores it into the new project, compares the two, tests the result and
# writes a report that can be pasted in public. It takes no dump from outside, so people's data can't
# get in. It refuses a project that already has a table, an account or a file, and deletes nothing
# there: the owner deletes the whole project at the end.
# Guide: docs/suporte/backup-e-restauracao.md. Usage:
#   scripts/backup/rehearse-hosted.sh <ref of the new project>.supabase.co
# It asks for NEW_DB_URL, SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY, without showing
# them, when they are not in the environment.
# REHEARSAL_LOCAL_STAND_IN and REHEARSAL_TAMPER_SQL are only for rehearse-hosted-selftest.sh.
set -euo pipefail
umask 077
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
# shellcheck source=scripts/backup/lib.sh
source "$here/lib.sh"
cd "$repo"

[ $# -eq 1 ] || die "usage: $0 <ref of the new project>.supabase.co"
for name in NEW_DB_URL SUPABASE_URL SUPABASE_ANON_KEY SUPABASE_SERVICE_ROLE_KEY; do
  if [ -z "${!name:-}" ] && [ -t 0 ]; then
    read -rsp "$name (not shown): " "$name"
    echo
  fi
done
check_url NEW_DB_URL

# From here on only on_target sees the target: nothing that builds the source stack gets its address
address="$1"
target_db="$NEW_DB_URL"
target_api="${SUPABASE_URL:-}"
target_anon="${SUPABASE_ANON_KEY:-}"
target_key="${SUPABASE_SERVICE_ROLE_KEY:-}"
unset NEW_DB_URL SUPABASE_URL SUPABASE_ANON_KEY SUPABASE_SERVICE_ROLE_KEY
# Never the Supabase CLI account of whoever runs this
unset SUPABASE_ACCESS_TOKEN SUPABASE_DB_PASSWORD
target_ssl=require
[ "${REHEARSAL_LOCAL_STAND_IN:-}" != yes ] || target_ssl=prefer # the local stack has no TLS
on_target() {
  NEW_DB_URL="$target_db" DB_URL="$target_db" PSQL_URL="$target_db" PGSSLMODE="$target_ssl" \
    SUPABASE_URL="$target_api" SUPABASE_ANON_KEY="$target_anon" SUPABASE_SERVICE_ROLE_KEY="$target_key" "$@"
}
helper() { on_target npx tsx scripts/backup/hosted-rehearsal.ts "$@"; }

helper guard "$address" || exit 1
unset SUPABASE_PROJECT_ID
[ -z "${REHEARSAL_TAMPER_SQL:-}" ] || [ "${REHEARSAL_LOCAL_STAND_IN:-}" = yes ] ||
  die "REHEARSAL_TAMPER_SQL is only for the self-test"

work="$(mktemp -d)"
export REHEARSAL_RESULTS="$work/results"
touch "$REHEARSAL_RESULTS"
record() { (IFS=$'\t' && echo "$*") >>"$REHEARSAL_RESULTS"; }

stage=""
since=0
begin() { # <stage>: the time since the last one goes to the report
  [ -z "$stage" ] || record time "$stage" "$((SECONDS - since))"
  stage="$1"
  since=$SECONDS
}

report=""
finish() {
  local status=$?
  trap - EXIT
  if [ -n "$report" ]; then
    begin ""
    mkdir -p "$(dirname "$report")"
    if helper report "$report"; then
      [ "$status" = 0 ] || status=1
    else
      status=1
    fi
    echo "Report: $report"
    echo "Now delete the new project in the panel: Project Settings > General > Delete project."
  fi
  stop_stacks
  rm -rf "$work"
  exit "$status"
}
trap finish EXIT

# The output of what talks to the target may name it: it is only shown after a failure, redacted
hidden() { # <command...>
  "$@" >"$work/log" 2>&1 || {
    [ $? != 124 ] || echo "It did not finish in time: $limit" >&2
    tail -20 "$work/log" | helper redact >&2
    return 1
  }
}
# A project that stops answering fails the step instead of holding the rehearsal forever
limit=10m
limited() { on_target timeout --foreground --kill-after=10s "$limit" "$@"; }
ask() { # <sql>: the answer goes to $answer
  hidden on_target query "$1" && answer="$(cat "$work/log")"
}

echo "Looking at the new project…"
begin target
ask "$CONTENT_SQL" ||
  die "couldn't read the new project's database. Wrong password, or a network without IPv6: use the Session pooler"
[ "$answer" = 0 ] || die "the target already has tables, accounts or files: nothing was sent"
record check empty pass
ask 'SHOW server_version'
record version postgres-target "${answer%% *}"
major="$(sed -nE 's/^major_version = ([0-9]+)$/\1/p' database/db-test/supabase/config.toml)"
[ "${answer%%.*}" -ge "$major" ] || die "the new project runs Postgres ${answer%%.*}, older than $major: nothing was sent"
record check version pass
hidden limited npx tsx scripts/backup/rehearsal-checks.ts preflight "$address" ||
  die "the new project refused the keys: nothing was sent"
record check keys pass
for attempt in {1..20}; do
  ask "SELECT to_regclass('realtime.messages') IS NOT NULL"
  [ "$answer" != t ] || break
  [ "$attempt" != 20 ] || die "the new project has no realtime.messages yet: open Realtime in the panel and run this again"
  sleep 3
done

report="$repo/reports/ensaio-hospedado-$(date +%Y-%m-%d-%H%M%S).md"
begin source
start_source
PSQL_URL="$SOURCE_URL" query 'SHOW server_version' >"$work/version"
record version postgres-source "$(cut -d' ' -f1 "$work/version")"
record version auth-source "$(with_keys source node -e \
  'fetch(process.env.SUPABASE_URL + "/auth/v1/health", { headers: { apikey: process.env.SUPABASE_ANON_KEY } }).then((r) => r.json()).then((h) => console.log(h.version))')"
record version cli "$(npx supabase --version 2>/dev/null)"
record version commit "$(git rev-parse --short=12 HEAD)"
dump_source
record check dump pass

begin restore
echo "Restoring into the new project…"
if hidden limited scripts/backup/restore.sh "$work/before"; then
  record check restore pass
else
  record check restore fail
  exit 1
fi
images="$(grep -c '"sha256"' "$work/before/storage-manifest.json")"
if hidden limited npx tsx scripts/backup/storage-objects.ts restore "$work/before" "$address"; then
  record check images pass "$images"
else
  record check images fail "$images"
fi
[ -z "${REHEARSAL_TAMPER_SQL:-}" ] || hidden on_target query "$REHEARSAL_TAMPER_SQL"

begin compare
echo "Comparing the two databases…"
hidden limited scripts/backup/dump.sh "$work/after"
managed_catalog "$SOURCE_URL" >"$work/before/managed.catalog"
hidden on_target managed_catalog "$target_db"
mv "$work/log" "$work/after/managed.catalog"
helper compare "$work"

begin checks
echo "Testing the new project…"
limited npx tsx scripts/backup/rehearsal-checks.ts check "$address" || true # the report says what failed
