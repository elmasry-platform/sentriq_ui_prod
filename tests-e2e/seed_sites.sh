#!/usr/bin/env bash
# Runner and shell-side preflight for the E2E site fixture.
#
#   ./supabase/e2e/seed_sites.sh                 # DRY RUN: runs the seed inside a transaction and rolls it back
#   ./supabase/e2e/seed_sites.sh --apply         # writes the fixture (needs the authorization the report asks for)
#
# It refuses to run at all unless every check below passes. The SQL file repeats the checks in-database, so a wrong
# connection cannot slip through the shell layer either.
#
# Environment:
#   E2E_DATABASE_URL   the TEST project connection string. The password is never printed and never echoed.
#   E2E_TENANT_ID      company A (defaults to the QA Co 1 tenant the journeys use)
#   E2E_TENANT_B_ID    company B (defaults to the second TEST company)
#   E2E_EXPECTED_SYSTEM_IDENTIFIER   optional: pg_control_system().system_identifier of the TEST cluster. When set,
#                                    the seed aborts if the database it reached has a different one.
#
# Exit codes: 0 ok, 2 a preflight refusal, 1 psql failed.

set -euo pipefail

TEST_PROJECT_REF="ekwimtbmfouiobjwpuev"
TENANT_A="${E2E_TENANT_ID:-991c4017-5906-416c-9081-04d93923ca46}"
TENANT_B="${E2E_TENANT_B_ID:-8be466fa-897f-4c3a-a77b-b312926d5b8b}"
DEMO_TENANT="c9c55555-2c22-437d-b285-718f02e16ead"
MODE="dry-run"
[ "${1:-}" = "--apply" ] && MODE="apply"

die() { echo "e2e_seed_refused: $*" >&2; exit 2; }

# 1. The connection must exist and must be the TEST project. Both Supabase URL shapes carry the ref: the shared
#    pooler puts it in the user (postgres.<ref>) and the direct host is db.<ref>.supabase.co.
[ -n "${E2E_DATABASE_URL:-}" ] || die "E2E_DATABASE_URL is not set"
URL_NO_PASS="$(printf '%s' "$E2E_DATABASE_URL" | sed -E 's#(://[^:]+):[^@]*@#\1:***@#')"
case "$E2E_DATABASE_URL" in
  *"$TEST_PROJECT_REF"*) : ;;
  *) die "the connection does not name the TEST project $TEST_PROJECT_REF (host/user seen: $(printf '%s' "$URL_NO_PASS" | sed -E 's#.*@##'))" ;;
esac
case "$E2E_DATABASE_URL" in
  *prod*|*PROD*) die "the connection string mentions prod; this fixture is TEST only" ;;
esac

# 2. The two companies must be the ones the journeys are configured with, and neither may be the demo company.
[ "$TENANT_A" != "$TENANT_B" ] || die "E2E_TENANT_ID and E2E_TENANT_B_ID are the same"
[ "$TENANT_A" != "$DEMO_TENANT" ] || die "company A is the Nile Food demo tenant; this fixture never writes there"
[ "$TENANT_B" != "$DEMO_TENANT" ] || die "company B is the Nile Food demo tenant; this fixture never writes there"

# 3. psql must exist, and the seed file must be next to this script.
command -v psql >/dev/null 2>&1 || die "psql is not installed"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SEED="$HERE/seed_sites.sql"
[ -f "$SEED" ] || die "seed_sites.sql not found next to this script"

echo "target      : $(printf '%s' "$URL_NO_PASS" | sed -E 's#\?.*##')"
echo "project ref : $TEST_PROJECT_REF"
echo "company A   : $TENANT_A"
echo "company B   : $TENANT_B"
echo "mode        : $MODE"
[ "$MODE" = "dry-run" ] && echo "note        : dry run. Everything below runs inside a transaction and is rolled back."

PSQL_ARGS=(--no-psqlrc -v ON_ERROR_STOP=1
  -v "project_ref=$TEST_PROJECT_REF"
  -v "tenant_a=$TENANT_A"
  -v "tenant_b=$TENANT_B"
  -v "expected_system_identifier=${E2E_EXPECTED_SYSTEM_IDENTIFIER:-}")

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
