# Review sheet: the E2E site fixture (not applied)

Nothing here has been run. The seed is delivered for review; the report asks for authorization before it is applied.

## Files

| File | What it is |
| --- | --- |
| `supabase-e2e/seed_sites.sql` | The fixture itself: preflight, two site rows, the site_access grants, a post-write verification block, and a verification select. |
| `supabase-e2e/seed_sites.sh` | The runner and the shell-side preflight. Dry run by default. |

Proposed repo path: `supabase/e2e/seed_sites.sql` and `supabase/e2e/seed_sites.sh`, next to the existing
`supabase/e2e/` database suite. It is deliberately **not** under `supabase/migrations/`, so `supabase db push` and
`supabase db reset` never see it. `supabase/config.toml` already keeps `[db.seed] enabled = false`, so it is not
picked up as a seed either.

## Expected database changes

Two tables, no DDL, no functions, no policies, no roles, no `auth.users` rows.

### 1. `core.sites`: two rows

| id | tenant_id | name | code | city | status |
| --- | --- | --- | --- | --- | --- |
| `e2e00000-0000-4000-8000-0000000000a1` | `991c4017-5906-416c-9081-04d93923ca46` (QA Co 1) | `E2E Fixture Site A` | `E2E-QA1-01` | `Cairo` | `active` |
| `e2e00000-0000-4000-8000-0000000000b1` | `8be466fa-897f-4c3a-a77b-b312926d5b8b` (second TEST company) | `E2E Fixture Site B` | `E2E-C2-01` | `Cairo` | `active` |

Columns written: `id`, `tenant_id`, `name`, `code`, `city`, `status`. `org_unit_id` stays null, `created_at` takes the
column default. The schema checks this satisfies: `name` 1..200 after trim, `code` 1..40 after trim, `status` in
(`active`,`inactive`), unique `(tenant_id, id)`, unique `(tenant_id, code)`.

### 2. `iam.site_access`: one row per active membership of each of the two companies

Columns written: `tenant_id`, `membership_id`, `site_id`, `granted_by`, `active` (true). `granted_by` is the company's
own `company_superadmin`, else its earliest `company_admin`, taken from `iam.memberships`; the column references
`auth.users`, so no new user is created.

Row count, measured today:

- QA Co 1 has **9 active memberships** (`hse-admin` as company_admin, plus `hse-reviewer1`, `hse-reviewer2`,
  `hse-othersite`, `hse-inspector`, `hse-approver`, `hse-author`, `hse-inspector-plain`, `QA Employee One` as
  employees), so the seed writes **9 site_access rows** for site A.
- The second company has at least `hse-company2`. Its full member list is not readable from QA Co 1's session because
  RLS scopes `v_memberships` to the caller's own companies, so the seed writes one row per active membership it finds
  there, and the verification select prints the count it actually wrote.

If the intent is narrower (only the accounts the journeys use), say so and the grant list becomes explicit
membership ids instead of "every active member".

### 3. Nothing else

- No row in `core.tenants`, `iam.memberships`, `iam.roles`, `iam.role_versions`, `iam.member_permissions`,
  `iam.member_permission_decisions`, `hse.*`, `auth.users`, `storage.*`.
- The Nile Food demo tenant `c9c55555-2c22-437d-b285-718f02e16ead` is refused by name in both the shell and the SQL.

## Idempotency

- Fixture key: the pair `(tenant_id, code)`, with the codes `E2E-QA1-01` and `E2E-C2-01` reserved for this fixture and
  the ids fixed literals. The insert is `on conflict (id) do update ... where core.sites.tenant_id = excluded.tenant_id`,
  so a second run rewrites the same two rows with the same values and inserts nothing.
- The site_access insert is `on conflict (tenant_id, membership_id, site_id) do nothing`, so a second run adds no rows.
- Second run, precisely: `INSERT 0 2` becomes `UPDATE 2` on the same two ids with identical values, `INSERT 0 0` for
  site_access, and the verification select prints the same two rows with the same counts. Net data change on a second
  run: none.

## Preflight, and what aborts

Shell (`seed_sites.sh`), before psql is even called:

1. `E2E_DATABASE_URL` is set.
2. The connection string names the TEST project ref `ekwimtbmfouiobjwpuev` (the shared pooler carries it in the user,
   the direct host in `db.<ref>.supabase.co`).
3. The connection string does not contain `prod`.
4. Company A and company B differ and neither is the demo tenant.
5. `psql` exists and the SQL file sits next to the script.

In the database (`seed_sites.sql`), inside the same transaction:

6. `current_user` is `postgres` or `supabase_admin` (privileged fixture setup only).
7. `e2e.project_ref` equals the TEST ref.
8. `supabase_migrations.schema_migrations` holds exactly 123 rows with head `202612050007`, and `api.v_sites` exists.
   A different ledger means a different database, and the seed aborts.
9. Both tenant ids exist in `core.tenants` and are `active`.
10. Neither target is the demo tenant, and the two targets differ.
11. The reserved codes do not already belong to a different row id.
12. If `E2E_EXPECTED_SYSTEM_IDENTIFIER` is supplied, `pg_control_system().system_identifier` must match it. The
    preflight always prints the value it read, so the TEST cluster's identifier can be recorded once and enforced
    afterwards.

Any failure raises `e2e_seed_refused: ...` and the transaction rolls back; nothing is written.

## Modes

- `./supabase/e2e/seed_sites.sh` (default) runs everything inside `begin ... rollback`. The preflight and the fixture
  statements really execute against TEST and are then undone, which is the honest dry run: it proves the SQL works
  without leaving rows behind.
- `./supabase/e2e/seed_sites.sh --apply` runs it with `--single-transaction` and commits.

## Credentials

The privileged connection is used only by this script, only to write the two sites and their access rows. The journeys
never use it: they sign in as the TEST users (`hse-admin`, `hse-inspector`, `hse-approver`, `hse-company2`, ...) and go
through the normal API with their own tokens. The connection string is read from the environment, never printed; the
runner masks anything that looks like a password.

## Rollback

```sql
delete from iam.site_access
 where site_id in ('e2e00000-0000-4000-8000-0000000000a1','e2e00000-0000-4000-8000-0000000000b1');
delete from core.sites
 where id in ('e2e00000-0000-4000-8000-0000000000a1','e2e00000-0000-4000-8000-0000000000b1');
```

Safe only while nothing references the sites. Once a journey has written an inspection against site A, the
`core.sites` delete is refused by the foreign keys (`hse.inspections` and friends reference `(tenant_id, site_id)` on
delete restrict), which is the intended protection: the fixture then stays and the inspection data goes with it.

## The one thing this seed does not settle

Visibility of a site is decided by the RLS policy `phase1_site_select` on `core.sites`, which asks
`private.phase1_permission_allowed(tenant_id, 'view_all', site_id, org_unit_id, false)` or the same for
`scope_assign`. The seed grants `iam.site_access`, which is the product's own mechanism for putting a member on a
site, but it does not grant permissions and will not: the permission matrix is the product's, not a fixture's.

So after the seed there are two possible outcomes, and both are visible immediately in the verification select and in
`GET /v1/sites` with a real token:

- the fixture members see the site, and the write journeys run; or
- `members_with_access` is 9 but the members still get `[]`, which means the QA Co 1 roles do not carry `view_all` for
  an employee. That would be a permission-fixture gap to report and decide separately, not something this seed should
  paper over.
