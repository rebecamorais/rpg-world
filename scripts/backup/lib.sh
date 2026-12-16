# Shared by dump.sh, restore.sh and rehearse.sh. Not a command.
# psql comes from the Postgres image the local stack already uses, so nothing has to be installed.
PSQL_IMAGE="${PSQL_IMAGE:-public.ecr.aws/supabase/postgres:17.12.0.006}"

die() {
  echo "ERROR: $*" >&2
  exit 1
}

# run_psql <folder mounted as /work> <psql arguments>. The connection string goes in by environment,
# so it shows up neither in this script's output nor in the docker command line.
run_psql() {
  local folder="$1"
  shift
  docker run --rm --network host --env PSQL_URL --volume "$folder":/work:ro --workdir /work \
    --entrypoint sh "$PSQL_IMAGE" -c 'exec psql "$PSQL_URL" --no-psqlrc "$@"' psql "$@"
}
