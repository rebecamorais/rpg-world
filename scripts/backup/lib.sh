# Shared by dump.sh, restore.sh and rehearse.sh. Not a command.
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

# run_psql <folder mounted as /work> <psql arguments>. The connection string goes in by environment,
# so it shows up neither in the output nor in the docker command line. (The Supabase CLI, in dump.sh,
# takes it as an argument: other users of this computer could see it in `ps` while it runs.)
run_psql() {
  local folder="$1"
  shift
  docker run --rm --network host --env PSQL_URL --volume "$folder":/work:ro --workdir /work \
    --entrypoint sh "$PSQL_IMAGE" -c 'exec psql "$PSQL_URL" --no-psqlrc "$@"' psql "$@"
}
