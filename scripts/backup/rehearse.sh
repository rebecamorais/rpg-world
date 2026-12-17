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
  stop_stacks
  rm -rf "$work"
}
trap cleanup EXIT

start_source
dump_source

make_stack target
start_stack target
NEW_DB_URL="$TARGET_URL" scripts/backup/restore.sh "$work/before"
restore_images() { with_keys target npx tsx scripts/backup/storage-objects.ts restore "$work/before" "$1"; }
refused() { # <address> <what the refusal says>
  if restore_images "$1" >"$work/refusal" 2>&1; then die "the image restore should have refused: $2"; fi
  grep -q "$2" "$work/refusal" || die "refused for another reason: $(cat "$work/refusal")"
}
refused production.example "the address given"
restore_images "$TARGET_ADDRESS"
# The project now has files: a second run must be refused
refused "$TARGET_ADDRESS" "already serves"

echo "Comparing the two databases…"
managed_catalog "$SOURCE_URL" >"$work/source.catalog"
managed_catalog "$TARGET_URL" >"$work/target.catalog"
[ -s "$work/source.catalog" ] || die "the catalog listing came out empty"
diff -u "$work/source.catalog" "$work/target.catalog" || die "something in auth, storage or realtime differs: the dump misses it"
DB_URL="$TARGET_URL" scripts/backup/dump.sh "$work/after" >/dev/null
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
