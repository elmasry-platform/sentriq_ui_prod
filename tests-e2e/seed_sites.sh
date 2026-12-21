#!/usr/bin/env bash
# Runner and shell-side preflight for the E2E site fixture.
#
#   ./supabase/e2e/seed_sites.sh                 # DRY RUN: the whole seed inside a transaction, rolled back
#   ./supabase/e2e/seed_sites.sh --apply         # writes the fixture (needs explicit authorization)
#
# The database proves its own identity from inside (see seed_sites.sql: the cluster fingerprint). This script adds the
# transport checks the database cannot make about the connection it was handed, and refuses when anything is unknown.
#
# Environment:
#   E2E_DATABASE_URL                TEST project connection string. Never printed; the password is masked.
#   E2E_TENANT_ID                   company A (defaults to the QA Co 1 tenant the journeys use)
#   E2E_TENANT_B_ID                 company B (defaults to the second TEST company)
#   E2E_SEED_MEMBERSHIPS            REQUIRED, comma separated membership uuids. Only these get site access.
#   E2E_EXPECTED_SYSTEM_IDENTIFIER  REQUIRED, the TEST cluster's pg_control_system().system_identifier. Read it once
#                                   from the TEST project with: select system_identifier from pg_control_system();
#                                   Without it the seed refuses, because a project-ref string proves nothing about
#                                   which database was actually reached.
#
# Exit codes: 0 ok, 2 a preflight refusal, 1 psql failed.

set -euo pipefail

TEST_PROJECT_REF="ekwimtbmfouiobjwpuev"
TEST_POOLER_HOST="aws-0-eu-central-1.pooler.supabase.com"
TEST_DIRECT_HOST="db.${TEST_PROJECT_REF}.supabase.co"
TENANT_A="${E2E_TENANT_ID:-991c4017-5906-416c-9081-04d93923ca46}"
TENANT_B="${E2E_TENANT_B_ID:-8be466fa-897f-4c3a-a77b-b312926d5b8b}"
DEMO_TENANT="c9c55555-2c22-437d-b285-718f02e16ead"
MODE="dry-run"
[ "${1:-}" = "--apply" ] && MODE="apply"

die() { echo "e2e_seed_refused: $*" >&2; exit 2; }

# --- 1. Connection identity, checked at the transport level ------------------------------------------------
[ -n "${E2E_DATABASE_URL:-}" ] || die "E2E_DATABASE_URL is not set"

# Strip the password before anything can print the URL.
URL_NO_PASS="$(printf '%s' "$E2E_DATABASE_URL" | sed -E 's#(://[^:/@]+):[^@]*@#\1:***@#')"

# host and user out of postgresql://user:pass@host:port/db
AUTHORITY="$(printf '%s' "$E2E_DATABASE_URL" | sed -E 's#^[a-zA-Z+]+://##; s#/.*$##; s#\?.*$##')"
DB_USER="$(printf '%s' "$AUTHORITY" | sed -E 's#^([^:@]*).*#\1#')"
DB_HOST="$(printf '%s' "$AUTHORITY" | sed -E 's#^[^@]*@##; s#:[0-9]+$##')"

case "$E2E_DATABASE_URL" in
  *prod*|*PROD*) die "the connection string mentions prod; this fixture is TEST only" ;;
esac

if [ "$DB_HOST" = "$TEST_POOLER_HOST" ]; then
  # The shared pooler carries the project ref in the user: postgres.<ref>
  [ "$DB_USER" = "postgres.${TEST_PROJECT_REF}" ] || \
    die "pooler host is the TEST pooler but the user is '$DB_USER', expected 'postgres.${TEST_PROJECT_REF}'"
elif [ "$DB_HOST" = "$TEST_DIRECT_HOST" ]; then
  [ "$DB_USER" = "postgres" ] || die "direct TEST host with user '$DB_USER', expected 'postgres'"
else
  die "connection host is '$DB_HOST', which is neither '$TEST_POOLER_HOST' (user postgres.${TEST_PROJECT_REF}) nor '$TEST_DIRECT_HOST'. Refusing to run against an unidentified host."
fi

# --- 2. Fixture scope ---------------------------------------------------------------------------------------
[ "$TENANT_A" != "$TENANT_B" ] || die "E2E_TENANT_ID and E2E_TENANT_B_ID are the same"
[ "$TENANT_A" != "$DEMO_TENANT" ] || die "company A is the Nile Food demo tenant; this fixture never writes there"
[ "$TENANT_B" != "$DEMO_TENANT" ] || die "company B is the Nile Food demo tenant; this fixture never writes there"

[ -n "${E2E_SEED_MEMBERSHIPS:-}" ] || die "E2E_SEED_MEMBERSHIPS is not set. It must list exactly the journey memberships that may reach the two sites."
case "$E2E_SEED_MEMBERSHIPS" in
  *' '*) die "E2E_SEED_MEMBERSHIPS must not contain spaces" ;;
esac

[ -n "${E2E_EXPECTED_SYSTEM_IDENTIFIER:-}" ] || die "E2E_EXPECTED_SYSTEM_IDENTIFIER is not set. Read it from TEST with 'select system_identifier from pg_control_system()'; without it the database cannot be identified."

# --- 3. Tooling ---------------------------------------------------------------------------------------------
command -v psql >/dev/null 2>&1 || die "psql is not installed"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SEED="$HERE/seed_sites.sql"
[ -f "$SEED" ] || die "seed_sites.sql not found next to this script"

echo "host        : $DB_HOST"
echo "user        : $DB_USER"
echo "project ref : $TEST_PROJECT_REF"
echo "cluster id  : $E2E_EXPECTED_SYSTEM_IDENTIFIER"
echo "company A   : $TENANT_A"
echo "company B   : $TENANT_B"
echo "memberships : $E2E_SEED_MEMBERSHIPS"
echo "mode        : $MODE"
[ "$MODE" = "dry-run" ] && echo "note        : dry run. Everything runs inside a transaction and is rolled back."

PSQL_ARGS=(--no-psqlrc -v ON_ERROR_STOP=1
  -v "project_ref=$TEST_PROJECT_REF"
  -v "tenant_a=$TENANT_A"
  -v "tenant_b=$TENANT_B"
  -v "memberships=$E2E_SEED_MEMBERSHIPS"
  -v "expected_system_identifier=$E2E_EXPECTED_SYSTEM_IDENTIFIER")

set +e
if [ "$MODE" = "dry-run" ]; then
  psql "$E2E_DATABASE_URL" "${PSQL_ARGS[@]}" -c "begin" -f "$SEED" -c "rollback" 2>&1 | sed -E 's#(password=)[^ ]+#\1***#g'
  STATUS=${PIPESTATUS[0]}
else
  psql "$E2E_DATABASE_URL" "${PSQL_ARGS[@]}" --single-transaction -f "$SEED" 2>&1 | sed -E 's#(password=)[^ ]+#\1***#g'
  STATUS=${PIPESTATUS[0]}
fi
set -e

if [ "$STATUS" -ne 0 ]; then
  echo "e2e_seed_failed: psql exited $STATUS. Nothing was written: the transaction rolled back." >&2
  exit 1
fi

if [ "$MODE" = "dry-run" ]; then
  echo "e2e_seed_dry_run_ok: the preflight passed and the fixture statements ran, then the transaction was rolled back."
else
  echo "e2e_seed_applied: the two site fixtures and their site_access rows are in place."
fi
