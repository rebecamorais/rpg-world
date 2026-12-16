#!/usr/bin/env bash
# Rehearses a whole backup and restore on this computer, with invented data only: builds a source
# stack from the migrations, dumps it, restores into a blank stack and compares the two.
# Creates two disposable Supabase stacks (rpgw-backup-source, rpgw-backup-target) and removes them at
# the end. It never touches the dev or test stack, nor anything outside this computer.
# Usage: scripts/backup/rehearse.sh
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
# shellcheck source=scripts/backup/lib.sh
source "$here/lib.sh"
cd "$repo"

work="$(mktemp -d)"
cleanup() {
  for stack in source target; do
    [ ! -d "$work/$stack" ] || npx supabase stop --no-backup --workdir "$work/$stack" >/dev/null 2>&1 || true
  done
  rm -rf "$work"
}
trap cleanup EXIT

# Ports 57400-57499 and 58400-58499: away from dev (543xx) and test (544xx).
make_stack() { # <name> <port prefix>
  mkdir -p "$work/$1/supabase"
  sed -E -e "s/^project_id = .*/project_id = \"rpgw-backup-$1\"/" \
    -e "s/^((shadow_|smtp_)?port = )544([0-9]{2})/\1$2\3/" \
    -e 's/, "test_helpers"//' -e 's/^sql_paths = .*/sql_paths = []/' \
    database/db-test/supabase/config.toml >"$work/$1/supabase/config.toml"
  ! grep -Eq '^(shadow_|smtp_)?port = 54[34]' "$work/$1/supabase/config.toml" || die "a port of $1 was not moved"
}
start() { # <name>
  echo "Starting the $1 stack…"
  npx supabase start --workdir "$work/$1" \
    -x studio,imgproxy,edge-runtime,logflare,vector,supavisor,postgres-meta >"$work/$1.log" 2>&1 ||
    { tail -5 "$work/$1.log" >&2; die "the $1 stack did not start"; }
}
with_keys() { # <name> <command...>
  local name="$1" API_URL SERVICE_ROLE_KEY ANON_KEY
  shift
  eval "$(npx supabase status --workdir "$work/$name" -o env 2>/dev/null | grep -E '^(API_URL|SERVICE_ROLE_KEY|ANON_KEY)=')"
  SUPABASE_URL="$API_URL" SUPABASE_SERVICE_ROLE_KEY="$SERVICE_ROLE_KEY" SUPABASE_ANON_KEY="$ANON_KEY" "$@"
}

make_stack source 574
make_stack target 584
# The demo's characters, parties and backpacks: real shapes, invented people
cp -r database/db-dev/seeds "$work/source/supabase/seeds"
sed -i 's#^sql_paths = .*#sql_paths = ["./seeds/*.sql"]#' "$work/source/supabase/config.toml"
cp -r database/migrations "$work/source/supabase/migrations"
source_url=postgresql://postgres:postgres@127.0.0.1:57432/postgres
target_url=postgresql://postgres:postgres@127.0.0.1:58432/postgres

start source
with_keys source npx tsx scripts/backup/rehearsal-checks.ts seed
DB_URL="$source_url" scripts/backup/dump.sh "$work/before"
with_keys source npx tsx scripts/backup/storage-objects.ts backup "$work/before"

start target
NEW_DB_URL="$target_url" scripts/backup/restore.sh "$work/before"
restore_images() { with_keys target npx tsx scripts/backup/storage-objects.ts restore "$work/before" "$1"; }
refused() { # <address> <what the refusal says>
  if restore_images "$1" >"$work/refusal" 2>&1; then die "the image restore should have refused: $2"; fi
  grep -q "$2" "$work/refusal" || die "refused for another reason: $(cat "$work/refusal")"
}
refused production.example "the address given"
restore_images 127.0.0.1:58421
# The project now has files: a second run must be refused
refused 127.0.0.1:58421 "already serves"

echo "Comparing the two databases…"
for stack in source target; do
  url="${stack}_url"
  PSQL_URL="${!url}" run_psql "$here" --quiet --tuples-only --no-align --file managed-catalog.sql >"$work/$stack.catalog"
done
[ -s "$work/source.catalog" ] || die "the catalog listing came out empty"
diff -u "$work/source.catalog" "$work/target.catalog" || die "something in auth, storage or realtime differs: the dump misses it"
DB_URL="$target_url" scripts/backup/dump.sh "$work/after" >/dev/null
# pg_dump writes a random token per run (\restrict).
without_tokens() { grep -Ev '^(-- )?\\(un)?restrict ' "$1"; }
for file in roles schema managed-objects history-schema history; do
  diff -u <(without_tokens "$work/before/$file.sql") <(without_tokens "$work/after/$file.sql") || die "$file differs after the restore"
done
# Data: every table our migrations own and people's accounts, in any order, plus the sequences.
rows() {
  awk '/^COPY "(public|private)"|^COPY "auth"\."(users|identities)"/ { on = 1; table = $2 } on { print table, $0 } /^\\\.$/ { on = 0 } /setval\(/ { print }' "$1/data.sql" | LC_ALL=C sort
}
[ "$(rows "$work/before" | grep -c '^"public"')" -gt 100 ] || die "too little data to compare"
diff -u <(rows "$work/before") <(rows "$work/after") || die "the data differs after the restore"
echo "  ok  roles, schema, permissions, managed schemas, migration history and data are identical"

with_keys target npx tsx scripts/backup/rehearsal-checks.ts check
echo "Rehearsal passed."
