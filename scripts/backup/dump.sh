#!/usr/bin/env bash
# Dumps the database into a folder outside the repository. Reads DB_URL from the environment.
# Only reads the source database. Usage: scripts/backup/dump.sh <new folder>
set -euo pipefail
umask 077
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
# shellcheck source=scripts/backup/lib.sh
source "$here/lib.sh"

[ $# -eq 1 ] || die "usage: $0 <new folder outside the repository>"
check_url DB_URL
split_url "$DB_URL"
[ ! -e "$1" ] || die "$1 already exists; a dump never overwrites another one"
mkdir -p "$1"
out="$(cd "$1" && pwd -P)"
finished=""
# A dump that stopped halfway must not pass for a good one
trap '[ -n "$finished" ] || rm -rf "$out"' EXIT
if git -C "$out" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  die "the dump holds people's data and repositories get published: choose a folder outside any of them"
fi

dump() {
  local file="$1"
  shift
  echo "· $file"
  (cd "$repo" && PGPASSWORD="$URL_PASSWORD" npx supabase db dump --db-url "$URL_WITHOUT_PASSWORD" -f "$out/$file" "$@" >/dev/null 2>"$out/.error") || {
    # The CLI may repeat the connection string in an error: never print it.
    error="$(sed -E 's#postgres(ql)?://[^[:space:]"]+#<connection string>#g' "$out/.error")"
    # ...nor the password, which it may print apart from the string
    [ -z "$URL_PASSWORD" ] || error="${error//"$URL_PASSWORD"/<hidden>}"
    echo "$error" >&2
    rm -f "$out/.error"
    die "$file failed"
  }
  rm -f "$out/.error"
  [ -s "$out/$file" ] || die "$file came out empty"
}

dump roles.sql --role-only
dump schema.sql
# Not ours, and not restorable; the app uses neither. The vector tables: `postgres` may read them but not write them, so
# a dump that carries them can't be restored. The webhook log: a new project doesn't have that schema until webhooks are
# turned on.
dump data.sql --use-copy --data-only -x storage.buckets_vectors -x storage.vector_indexes -x supabase_functions.hooks -x supabase_functions.hooks_id_seq
# A table without rows adds nothing, and Supabase keeps adding internal tables to auth and storage: the
# restore would stop at the first one the new project doesn't have yet.
awk -f "$here/drop-empty-copies.awk" "$out/data.sql" >"$out/.data" || die "data.sql came out cut"
mv "$out/.data" "$out/data.sql"
dump history-schema.sql --schema supabase_migrations
dump history.sql --use-copy --data-only --schema supabase_migrations

echo "· managed-objects.sql"
PSQL_URL="$DB_URL" run_psql "$here" --quiet --tuples-only --no-align --file managed-objects.sql \
  >"$out/managed-objects.sql"
[ -s "$out/managed-objects.sql" ] || die "managed-objects.sql came out empty"

(cd "$out" && sha256sum -- *.sql >SHA256SUMS)
finished=yes
echo "Done: $(grep -c '^CREATE TRIGGER' "$out/managed-objects.sql") triggers and $(grep -c '^CREATE POLICY' "$out/managed-objects.sql") policies from the managed schemas."
echo "The images are not in here: run scripts/backup/storage-objects.ts too."
