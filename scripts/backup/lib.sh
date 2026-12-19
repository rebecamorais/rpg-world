# Shared by the scripts of this folder. Not a command.
# psql comes from the Postgres image the local stack already uses, so nothing has to be installed.
PSQL_IMAGE="${PSQL_IMAGE:-public.ecr.aws/supabase/postgres:17.12.0.006}"

die() {
  echo "ERROR: $*" >&2
  exit 1
}

# A malformed string makes psql repeat part of the password in its error: refuse it first.
check_url() { # <variable name>
  [ -n "${!1:-}" ] || die "$1 is empty (read -rs $1; export $1)"
  [[ "${!1}" =~ ^postgres(ql)?://[^[:space:]@/]+@[^[:space:]@]+$ ]] &&
    [[ ! "${!1}" =~ %([^0-9A-Fa-f]|.[^0-9A-Fa-f]|.?$) ]] ||
    die "$1 is not a valid connection string (a special character in the password must be percent-encoded)"
}

# The Supabase CLI takes the connection string as an argument, and the arguments of a running command
# show in `ps` to every user of this computer. Splits it: URL_WITHOUT_PASSWORD goes in the argument and
# the decoded password goes to the CLI in PGPASSWORD, which it reads when the string has none.
split_url() { # <connection string>
  local encoded
  if [[ "$1" =~ ^(postgres(ql)?://[^:@/]+):([^@]*)@(.*)$ ]]; then
    URL_WITHOUT_PASSWORD="${BASH_REMATCH[1]}@${BASH_REMATCH[4]}"
    encoded="${BASH_REMATCH[3]//\\/\\\\}"
    URL_PASSWORD="$(printf '%b' "${encoded//%/\\x}")"
  else
    URL_WITHOUT_PASSWORD="$1"
    URL_PASSWORD=""
  fi
}

# run_psql <folder mounted as /work> <psql arguments>. The connection string goes in by environment,
# so it shows up neither in the output nor in the docker command line.
# PGSSLMODE goes in only when it is set.
# PSQL_LIMIT (seconds) counts inside the container, where psql really runs: ending `docker run` from here
# would leave it working, and even committing. --init, or psql would be process 1, which ignores the
# signals that end it. With BACKUP_RUN, remove_containers finds whatever is left.
run_psql() {
  local folder="$1"
  shift
  # The password goes to the container apart from the string: `sh -c` expands $PSQL_URL into psql's
  # arguments, which `ps` shows to every user of this computer. Both are only prefixes of docker run.
  split_url "$PSQL_URL"
  PSQL_URL="$URL_WITHOUT_PASSWORD" PGPASSWORD="$URL_PASSWORD" \
    docker run --rm --init ${BACKUP_RUN:+--label "rpgw-backup-run=$BACKUP_RUN"} --network host \
    --env PSQL_URL --env PGPASSWORD --env PGSSLMODE --env PGCONNECT_TIMEOUT=20 --volume "$folder":/work:ro --workdir /work \
    --entrypoint sh "$PSQL_IMAGE" -c 'exec $0 psql "$PSQL_URL" --no-psqlrc "$@"' \
    "${PSQL_LIMIT:+timeout -k 10 $PSQL_LIMIT}" "$@"
}

# Asks for the last 6 characters of the target's ref, read from the terminal and not from stdin, when this
# computer doesn't know the production project and so can't tell the target is not it. Dies without a
# terminal. confirm_target <ref> [terminal, only for the tests]
confirm_target() {
  local ref="$1" tty="${2:-/dev/tty}" typed=""
  { : <"$tty"; } 2>/dev/null || die "this computer doesn't know the production project, so the target can't be told apart from it: run this from a terminal and confirm the project"
  read -r -p "This computer doesn't know the production project. Type the last 6 characters of the NEW project's ref (copy them from its panel): " typed <"$tty" >&2 ||
    die "no confirmation: nothing was sent"
  [ "$typed" = "${ref: -6}" ] || die "that is not the end of the ref of the address given: nothing was sent"
}

remove_containers() { # every container run_psql started with this BACKUP_RUN
  local left
  left="$(docker ps --all --quiet --filter "label=rpgw-backup-run=$BACKUP_RUN")"
  # shellcheck disable=SC2086
  [ -z "$left" ] || docker rm --force $left >/dev/null 2>&1 || true
}

# A step with a time limit; $step is its process while it runs. timeout puts the step in a process group
# of its own and, when time runs out or it gets TERM, passes TERM to the whole group: npx, the node it
# started, restore.sh and its docker. (--foreground would end only npx.) Out of the terminal's group, a
# Ctrl-C doesn't reach the step: the caller ends it with end_step. timeout doesn't force what ignores
# TERM: --kill-after kills only its own child (uutils), and only while that child lives (GNU too). So
# after a step that ran out of time, and in end_step, what is left of the group gets SIGKILL.
step=""
run_limited() { # <seconds> <command...>
  local status=0 int term exit_trap stopping=""
  int="$(trap -p INT)" term="$(trap -p TERM)" exit_trap="$(trap -p EXIT)"
  trap 'stopping=130' INT TERM # until $step is known, a signal waits: end_step must find the step
  # The step's subshell must never run the caller's EXIT trap: a TERM to the whole group (a job
  # cancelled, `timeout` around the script) can land in it before its exec. Meanwhile INT and TERM are
  # only held, so nothing can exit while the EXIT trap is off.
  trap - EXIT
  (exec timeout --kill-after=10 "$1" "${@:2}") &
  step=$!
  eval "$exit_trap"
  # Then the caller's own, each straight from the hold: a signal it never trapped goes back to default
  if [ -n "$int" ]; then eval "$int"; else trap - INT; fi
  if [ -n "$term" ]; then eval "$term"; else trap - TERM; fi
  [ -z "$stopping" ] || exit "$stopping"
  wait "$step" || status=$?
  case "$status" in 124 | 137) kill_step_group ;; esac
  step=""
  return "$status"
}
kill_step_group() { kill -KILL -- "-$step" 2>/dev/null || true; } # timeout led the group
end_step() { # the running step, if any, and everything it started
  [ -n "$step" ] || return 0
  # Not before the step is timeout. Until its subshell execs, it has the hold's trap, and bash then
  # either drops a TERM (end_step would wait out the step's whole limit) or treats it as fatal and
  # runs the caller's EXIT trap in the subshell too. A `trap -` inside the subshell doesn't help.
  # Once it is timeout, a TERM always counts: it kills timeout before its handler is in place, and
  # kill_step_group takes what timeout had started by then.
  local shell
  shell="$(ps -o comm= -p "$$")" # the forked step has the script's name; $BASHPID here could be ps itself
  for _ in {1..100}; do # gone, a zombie ("bash <defunct>") or timeout ends the wait; 5 s at most
    [ "$(ps -o comm= -p "$step" 2>/dev/null || true)" = "$shell" ] || break
    sleep 0.05
  done
  kill -TERM "$step" 2>/dev/null || true # timeout passes it to the whole group
  wait "$step" 2>/dev/null || true
  kill_step_group # what ignored TERM, or outlived timeout's own child
  step=""
}

# Runs a command with its output in $work/out and its errors in $work/err. Apart, because Docker also
# talks on stderr (the first run downloads the image), and that is not part of an answer.
capture() { "$@" >"$work/out" 2>"$work/err"; }

# How much a project already holds: 0 only for a new one. Counts what is in public, the tables that
# somebody made in a schema of their own, accounts, buckets, files and migrations. With row_security off,
# a role that can't see every row gets an error instead of a smaller count.
CONTENT_SQL="SELECT (
    SELECT count(*) FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relkind IN ('r', 'p', 'v', 'm', 'f') AND (n.nspname = 'public' OR (
      n.nspname !~ '^pg_' AND n.nspname NOT IN ('information_schema', 'auth', 'storage', 'realtime',
        'extensions', 'graphql', 'graphql_public', 'vault', 'supabase_functions', 'supabase_migrations',
        'pgbouncer', 'pgsodium', 'pgsodium_masks', 'pgtle', 'net', 'cron')
      AND pg_catalog.pg_get_userbyid(c.relowner) !~ '^supabase_'
      AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_depend d
        WHERE d.classid = 'pg_catalog.pg_class'::pg_catalog.regclass AND d.objid = c.oid AND d.deptype = 'e')))
  ) + (SELECT count(*) FROM auth.users) + (SELECT count(*) FROM storage.buckets) + (SELECT count(*) FROM storage.objects)
  + CASE WHEN pg_catalog.to_regclass('supabase_migrations.schema_migrations') IS NULL THEN 0 ELSE
    (pg_catalog.xpath('/row/n/text()', pg_catalog.query_to_xml(
      'SELECT count(*) AS n FROM supabase_migrations.schema_migrations', false, true, '')))[1]::text::bigint END"
query() { # <sql>, against PSQL_URL
  run_psql "$here" --quiet --tuples-only --no-align --set ON_ERROR_STOP=1 \
    --command 'SET row_security = off' --command "$1"
}

# --- Disposable stacks of the rehearsals. They use $repo and $work (a temporary folder). ---

# Ports 57400-57499 (source) and 58400-58499 (target): away from dev (543xx) and test (544xx).
SOURCE_URL=postgresql://postgres:postgres@127.0.0.1:57432/postgres
TARGET_URL=postgresql://postgres:postgres@127.0.0.1:58432/postgres
TARGET_ADDRESS=127.0.0.1:58421

make_stack() { # <source|target>
  local prefix=574
  [ "$1" = source ] || prefix=584
  [ -z "$(docker ps --quiet --filter "name=^supabase_db_rpgw-backup-$1\$")" ] ||
    die "another rehearsal is running, or was killed: docker ps --filter name=rpgw-backup-$1"
  mkdir -p "$work/$1/supabase"
  sed -E -e "s/^project_id = .*/project_id = \"rpgw-backup-$1\"/" \
    -e "s/^((shadow_|smtp_)?port = )544([0-9]{2})/\1$prefix\3/" \
    -e 's/, "test_helpers"//' -e 's/^sql_paths = .*/sql_paths = []/' \
    "$repo/database/db-test/supabase/config.toml" >"$work/$1/supabase/config.toml"
  ! grep -Eq '^(shadow_|smtp_)?port = 54[34]' "$work/$1/supabase/config.toml" || die "a port of $1 was not moved"
}
start_stack() { # <name>
  echo "Starting the $1 stack…"
  npx supabase start --workdir "$work/$1" \
    -x studio,imgproxy,edge-runtime,logflare,vector,supavisor,postgres-meta >"$work/$1.log" 2>&1 ||
    { tail -5 "$work/$1.log" >&2; die "the $1 stack did not start"; }
}
stop_stacks() {
  local stack
  for stack in source target; do
    [ ! -d "$work/$stack" ] || npx supabase stop --no-backup --workdir "$work/$stack" >/dev/null 2>&1 || true
    rm -rf "${work:?}/$stack"
  done
}
with_keys() { # <name> <command...>
  local name="$1" API_URL SERVICE_ROLE_KEY ANON_KEY
  shift
  eval "$(npx supabase status --workdir "$work/$name" -o env 2>/dev/null | grep -E '^(API_URL|SERVICE_ROLE_KEY|ANON_KEY)=')"
  SUPABASE_URL="$API_URL" SUPABASE_SERVICE_ROLE_KEY="$SERVICE_ROLE_KEY" SUPABASE_ANON_KEY="$ANON_KEY" "$@"
}

# The source of every rehearsal, dumped into $work/before: our migrations, the demo's characters,
# parties and backpacks (real shapes, invented people) and a few accounts made on the spot.
start_source() {
  make_stack source
  cp -r "$repo/database/db-dev/seeds" "$work/source/supabase/seeds"
  sed -i 's#^sql_paths = .*#sql_paths = ["./seeds/*.sql"]#' "$work/source/supabase/config.toml"
  cp -r "$repo/database/migrations" "$work/source/supabase/migrations"
  start_stack source
}
dump_source() {
  with_keys source npx tsx scripts/backup/rehearsal-checks.ts seed
  DB_URL="$SOURCE_URL" scripts/backup/dump.sh "$work/before"
  with_keys source npx tsx scripts/backup/storage-objects.ts backup "$work/before"
}
managed_catalog() { # <connection string>
  PSQL_URL="$1" run_psql "$here" --quiet --tuples-only --no-align --file managed-catalog.sql
}
