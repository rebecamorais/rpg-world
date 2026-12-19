#!/usr/bin/env bash
# Restores a dump.sh folder into a NEW, empty Supabase project. Reads NEW_DB_URL from the environment.
# Refuses a project that already has tables, users or files. Usage: scripts/backup/restore.sh <dump folder>
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/backup/lib.sh
source "$here/lib.sh"

[ $# -eq 1 ] || die "usage: $0 <dump folder>"
check_url NEW_DB_URL
dump="$(cd "$1" && pwd -P)"
for file in roles schema data managed-objects history-schema history; do
  [ -s "$dump/$file.sql" ] || die "$file.sql is missing or empty in $dump"
done
(cd "$dump" && sha256sum --check --quiet SHA256SUMS) || die "the dump changed since it was made"

export PSQL_URL="$NEW_DB_URL"
used="$(query "$CONTENT_SQL")"
[ "$used" = "0" ] || die "the target already has tables, users, files or migrations: restore only into a new project"

# One transaction: it restores everything or nothing. The order matters:
#   1. no default privileges before the schema: a new project gives anon and authenticated full access to
#      every table and function `postgres` creates, and the dump only lists what each role HAS, so the
#      rights our migrations revoked would come back. schema.sql sets the original defaults at its end;
#   2. schema before managed-objects: the triggers call functions of the public schema;
#   3. data with triggers off (replica), or on_auth_user_created would create every profile a second time;
#   4. managed-objects after the data, with the triggers back on;
#   5. the migration history last, or the next `db push` applies every migration again.
no_default_privileges=""
for kind in TABLES FUNCTIONS SEQUENCES; do
  no_default_privileges+="ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON $kind FROM anon, authenticated, service_role;"
done
# terse: a COPY that fails would print the row, with someone's e-mail in it
# The first command asks again if the project is empty, now inside the transaction: somebody may have
# started to use it since.
still_empty="SET LOCAL row_security = off; DO \$check\$ BEGIN IF ($CONTENT_SQL) <> 0 THEN
  RAISE 'the target is no longer empty'; END IF; END \$check\$;"
run_psql "$dump" --quiet --single-transaction --set ON_ERROR_STOP=1 --set VERBOSITY=terse --output /dev/null \
  --command "$still_empty" \
  --file roles.sql \
  --command "$no_default_privileges" --file schema.sql \
  --command 'SET session_replication_role = replica' --file data.sql \
  --command 'SET session_replication_role = DEFAULT' --file managed-objects.sql \
  --file history-schema.sql --file history.sql
echo "Database restored. Next: scripts/backup/storage-objects.ts restore <folder> <address of the new project>."
