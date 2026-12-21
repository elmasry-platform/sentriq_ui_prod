# Review sheet: the E2E site fixture (not applied, not executed)

Nothing here has been run, not even in dry-run mode. No privileged connection has been opened. This is delivered for
review and stays unexecuted until there is an explicit go-ahead.

## Files

| File | What it is |
| --- | --- |
| `tests-e2e/seed_sites.sql` | The fixture: identity preflight, two site rows, the access grants for the listed memberships, a post-write verification block, and a verification select. |
| `tests-e2e/seed_sites.sh` | The runner and the transport-level preflight. Dry run by default. |

Proposed final home: `supabase/e2e/` in the database repo (`sentriq`). It is deliberately not under
`supabase/migrations/`, so `supabase db push` and `supabase db reset` never see it, and `supabase/config.toml` keeps
`[db.seed] enabled = false`.

## Database identity: proven, not assumed

A `project_ref` string on the command line proves nothing about which database the connection actually reached, so
identity is checked in two places and the seed refuses whenever anything is unknown.

Shell (`seed_sites.sh`), before psql is called:

1. `E2E_DATABASE_URL` is set.
2. The **host** parsed out of the connection string is exactly `aws-0-eu-central-1.pooler.supabase.com` or exactly
   `db.ekwimtbmfouiobjwpuev.supabase.co`. Any other host is refused by name.
3. The **pooler user** is exactly `postgres.ekwimtbmfouiobjwpuev` on the pooler host (and exactly `postgres` on the
   direct host). Any other user is refused.
4. The connection string does not contain `prod`.
5. Company A and company B differ, and neither is the demo tenant.
6. `E2E_SEED_MEMBERSHIPS` and `E2E_EXPECTED_SYSTEM_IDENTIFIER` are both present.

Database (`seed_sites.sql`), inside the same transaction:

7. `current_user` is `postgres` or `supabase_admin`.
8. **Cluster fingerprint**: `pg_control_system().system_identifier` equals `E2E_EXPECTED_SYSTEM_IDENTIFIER`. When that
   value is absent the seed **refuses**: an unverified cluster is unknown, not "probably fine". If the function cannot
   be read, it refuses as well.
9. `supabase_migrations.schema_migrations` holds exactly 123 rows with head `202612050007`, and `api.v_sites` exists.
10. Both tenant ids exist in `core.tenants` and are `active`.
11. The reserved site codes are not already held by a different row id.
12. The membership list is a comma separated list of uuids, and every one of them exists, is `active`, and belongs to
    one of the two target companies. A single bad entry refuses the whole run and names it.

The journeys read the database through PostgREST with `E2E_SUPABASE_URL` and `E2E_SUPABASE_ANON_KEY` from the environment, not by scraping a frontend bundle, and always with the caller's own token. The seed itself never uses the anon key: it needs the privileged connection, and nothing else.

How to obtain the fingerprint, once, from the TEST project:

```sql
select system_identifier from pg_control_system();
```

Record it, then pass it as `E2E_EXPECTED_SYSTEM_IDENTIFIER`. It is the only value in this fixture that has to come from
outside, and it is what turns "I pointed at a URL" into "I know which database this is".

## Expected database changes

Two tables. No DDL, no functions, no policies, no roles, no permissions, no `auth.users` rows.

### 1. `core.sites`: two rows

| id | tenant_id | name | code | city | status |
| --- | --- | --- | --- | --- | --- |
| `e2e00000-0000-4000-8000-0000000000a1` | `991c4017-5906-416c-9081-04d93923ca46` (QA Co 1) | `E2E Fixture Site A` | `E2E-QA1-01` | `Cairo` | `active` |
| `e2e00000-0000-4000-8000-0000000000b1` | `8be466fa-897f-4c3a-a77b-b312926d5b8b` (second TEST company) | `E2E Fixture Site B` | `E2E-C2-01` | `Cairo` | `active` |

Columns written: `id`, `tenant_id`, `name`, `code`, `city`, `status`. `org_unit_id` stays null, `created_at` takes the
default. Schema checks satisfied: `name` 1..200 after trim, `code` 1..40 after trim, `status` in
(`active`,`inactive`), unique `(tenant_id, id)`, unique `(tenant_id, code)`.

### 2. `iam.site_access`: exactly one row per LISTED membership, and nothing else

Columns written: `tenant_id`, `membership_id`, `site_id`, `granted_by`, `active` (true). `granted_by` is that company's
own `company_superadmin`, else its earliest `company_admin`, read from `iam.memberships`; the column references
`auth.users`, so no user is created.

Least privilege is enforced, not intended: the seed takes an explicit `E2E_SEED_MEMBERSHIPS` list, grants only those
memberships, only for the site of their own company, and then verifies two things before committing: the number of
active access rows on site A equals the number of listed company A memberships, and no access row exists on either
site for a membership that is not on the list.

The memberships the journeys use today (company A, from `iam.memberships`, read on 2026-12-13):

| Account | membership id | role |
| --- | --- | --- |
| hse-admin | `334eb390-daac-4b92-9a3e-e1fe190c0378` | company_admin |
| hse-approver | `942876d4-a39c-4747-996b-0ea5f7bf63fb` | employee |
| hse-author | `b0990a6d-ea22-4255-945a-aef7af0ccc25` | employee |
| hse-inspector | `2ac5ceb8-a600-4e47-bac2-ed060a5329bd` | employee |
| hse-inspector-plain | `7cfa7e56-2166-4a7b-9fcd-96d98f511108` | employee |
| hse-othersite | `224a4d07-3f3b-42a7-b984-342feb3ac9d4` | employee |
| hse-reviewer1 | `cbbebc9b-65a2-4751-8578-4d554b37eee2` | employee |
| hse-reviewer2 | `0bd9ce5a-c4de-4b46-a327-4ff2f60a9c82` | employee |
| QA Employee One | `4720124e-bdcb-4d86-b6b8-1805a190c508` | employee |

Company B's account is `hse-company2`, membership `ba641b1c-5d5a-48e8-91b5-5a5125ecef59`.

Which of these go in the list is a decision for the reviewer. The suggestion is the three the journeys actually sign in
as, per company: `hse-admin` and the restricted account for company A, `hse-company2` for company B. `hse-othersite`
is deliberately left out of that suggestion: its name suggests it exists to be the account that must NOT see the site.

### 3. Nothing else

No row in `core.tenants`, `iam.memberships`, `iam.roles`, `iam.role_versions`, `iam.role_version_permissions`,
`iam.member_permissions`, `iam.member_permission_decisions`, `hse.*`, `auth.users` or `storage.*`. The Nile Food demo
tenant `c9c55555-2c22-437d-b285-718f02e16ead` is refused by id in both the shell and the SQL.

## Idempotency

- Fixture key: the pair `(tenant_id, code)`, with the codes `E2E-QA1-01` and `E2E-C2-01` reserved and the ids fixed
  literals. The insert is `on conflict (id) do update ... where core.sites.tenant_id = excluded.tenant_id`.
- The access insert is `on conflict (tenant_id, membership_id, site_id) do nothing`.
- Second run, precisely: `UPDATE 2` on the same two ids with identical values, `INSERT 0 0` for site_access, and the
  same verification output. Net data change on a second run: none.

## Modes

- `./seed_sites.sh` (default) runs everything inside `begin ... rollback`. It proves the SQL against the real database
  without leaving rows behind.
- `./seed_sites.sh --apply` runs it with `--single-transaction` and commits.
- Neither has been run.

## Credentials

The privileged connection is used only by this script, only to write the two sites and their access rows. The journeys
never use it: they sign in as their own TEST users and go through the normal API with their own tokens. The connection
string is read from the environment, never printed, and the runner masks anything that looks like a password.

## Rollback

```sql
delete from iam.site_access
 where site_id in ('e2e00000-0000-4000-8000-0000000000a1','e2e00000-0000-4000-8000-0000000000b1');
delete from core.sites
 where id in ('e2e00000-0000-4000-8000-0000000000a1','e2e00000-0000-4000-8000-0000000000b1');
```

Safe only while nothing references the sites. Once a journey has written an inspection against site A, the
`core.sites` delete is refused by the foreign keys, which is the intended protection.

## What this seed does not settle, and what else is missing

1. **Site visibility is RLS, not site_access.** The policy `phase1_site_select` on `core.sites` asks
   `private.phase1_permission_allowed(tenant_id, 'view_all', site_id, org_unit_id, false)` or the same for
   `scope_assign`. The seed grants `iam.site_access`, the product's own way of putting a member on a site, and grants
   no permission. After the seed either the listed members see the site, or they do not and that is a permission
   fixture gap to decide separately.
2. **The permission matrix in QA Co 1 is not configured.** Measured with real sessions on 2026-12-13:
   `POST /v1/authorize` answers `{"allowed":false}` for every key tried, for the company_admin account as well as for
   an employee, and `POST /v1/actions` with a missing finding returns `404 finding_not_found` for both, so it says
   nothing about permission. Until the tenant carries its roles, published role versions, membership role assignments
   and HSE permission keys, the write journey's authorized-create path will be refused and the restricted-account
   denial cannot be distinguished from "nobody has any permission". That is a fixture decision, not something the
   journeys should invent.
3. **Company B has no findings or actions.** The A-to-B half of the two-way isolation needs one real finding and one
   real action in company B. The smallest fixture that satisfies it: one submitted inspection on site B deriving one
   finding (the same template shape the write journey uses), plus one corrective action on that finding. Expected rows:
   `hse.inspections` 1, `hse.findings` 1, `hse.actions` 1 (and the `hse.action_updates` row the create writes). Not
   written yet; it needs the same review as this seed.
