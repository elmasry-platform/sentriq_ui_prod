-- E2E site fixture for the Findings and Corrective Actions journeys.
--
-- WHAT THIS IS
--   A TEST-only data fixture, not a migration. It creates exactly two rows in core.sites (one per dedicated E2E
--   company) and the iam.site_access rows that make those sites reachable by each company's own members. It changes
--   no schema, no function, no policy and no role, and it never touches the Nile Food demo tenant.
--
-- WHY IT EXISTS
--   Both dedicated E2E companies (QA Co 1 and the second TEST company) hold users, a published form template and
--   nothing else. An inspection cannot be started without a site: the database refuses a sync start op with reason
--   site_access_lost, and GET /v1/sites returns []. There is no create-site route in the backend, api.sites is not
--   exposed to PostgREST, and the portal has no site screen, so a data fixture is the only path.
--
-- HOW IT RUNS
--   Through supabase/e2e/seed_sites.sh, which does the shell-side preflight and then calls:
--     psql "$E2E_DATABASE_URL" --single-transaction -v ON_ERROR_STOP=1 \
--          -v project_ref=ekwimtbmfouiobjwpuev \
--          -v tenant_a=<uuid> -v tenant_b=<uuid> \
--          -f supabase/e2e/seed_sites.sql
--   Nothing here is picked up by `supabase db reset`: supabase/config.toml keeps [db.seed] enabled = false and this
--   file does not live under supabase/migrations.
--
-- IDEMPOTENCY
--   The fixture key is the pair (tenant_id, code): codes E2E-QA1-01 and E2E-C2-01 are reserved for this fixture and
--   the row ids are fixed literals, so a second run updates the same two rows and inserts nothing. The site_access
--   insert is keyed by (tenant_id, membership_id, site_id) and does nothing on the rows it already wrote.

\set ON_ERROR_STOP on
-- These four variables are REQUIRED. psql leaves an undefined :'name' as literal text, so a missing one fails the
-- first statement instead of quietly seeding the wrong thing. The runner always supplies all four; the fourth may be
-- the empty string.
\set site_a 'e2e00000-0000-4000-8000-0000000000a1'
\set site_b 'e2e00000-0000-4000-8000-0000000000b1'

select set_config('e2e.project_ref', :'project_ref', false),
       set_config('e2e.expected_system_identifier', :'expected_system_identifier', false),
       set_config('e2e.tenant_a', :'tenant_a', false),
       set_config('e2e.tenant_b', :'tenant_b', false);

-- ---------------------------------------------------------------------------------------------------------------
-- PREFLIGHT: abort on any mismatch, before a single row is written.
-- ---------------------------------------------------------------------------------------------------------------
do $$
declare
  v_ref          text := current_setting('e2e.project_ref', true);
  v_expect_sysid text := current_setting('e2e.expected_system_identifier', true);
  v_tenant_a     uuid := current_setting('e2e.tenant_a')::uuid;
  v_tenant_b     uuid := current_setting('e2e.tenant_b')::uuid;
  v_forbidden    uuid := 'c9c55555-2c22-437d-b285-718f02e16ead'::uuid;
  v_expected_ref constant text := 'ekwimtbmfouiobjwpuev';
  v_expected_rows constant int := 123;
  v_expected_head constant text := '202612050007';
  v_rows int; v_head text; v_name text; v_status text; v_sysid text;
begin
  -- 1. Privileged fixture setup only. The journeys never use this connection: they sign in as their own TEST users
  --    and go through the normal API.
  if current_user not in ('postgres', 'supabase_admin') then
    raise exception 'e2e_seed_refused: must run as postgres or supabase_admin, current_user is %', current_user;
  end if;

  -- 2. The target must be the TEST project, named by the runner from the connection it is about to use.
  if v_ref is distinct from v_expected_ref then
    raise exception 'e2e_seed_refused: project_ref is %, expected %', coalesce(nullif(v_ref, ''), '<unset>'), v_expected_ref;
  end if;

  -- 3. Fingerprint the database: the release migrations must be applied, and exactly the set TEST carries.
  select count(*), max(version) into v_rows, v_head from supabase_migrations.schema_migrations;
  if v_rows <> v_expected_rows or v_head is distinct from v_expected_head then
    raise exception 'e2e_seed_refused: migration ledger is % rows with head %, expected % rows with head %',
      v_rows, coalesce(v_head, '<none>'), v_expected_rows, v_expected_head;
  end if;
  if to_regclass('api.v_sites') is null then
    raise exception 'e2e_seed_refused: api.v_sites is missing, this database does not carry the release';
  end if;

  -- 4. Both expected companies must exist and be active, and neither may be the demo company.
  if v_tenant_a = v_forbidden or v_tenant_b = v_forbidden then
    raise exception 'e2e_seed_refused: a target tenant is the Nile Food demo tenant; this fixture never writes there';
  end if;
  if v_tenant_a = v_tenant_b then
    raise exception 'e2e_seed_refused: the two target tenants are the same uuid';
  end if;

  select name, status into v_name, v_status from core.tenants where id = v_tenant_a;
  if v_name is null then
    raise exception 'e2e_seed_refused: company A % does not exist', v_tenant_a;
  end if;
  if v_status <> 'active' then
    raise exception 'e2e_seed_refused: company A % is %', v_tenant_a, v_status;
  end if;

  select name, status into v_name, v_status from core.tenants where id = v_tenant_b;
  if v_name is null then
    raise exception 'e2e_seed_refused: company B % does not exist', v_tenant_b;
  end if;
  if v_status <> 'active' then
    raise exception 'e2e_seed_refused: company B % is %', v_tenant_b, v_status;
  end if;

  -- 5. The reserved codes must not already belong to a different row, or the fixture would be ambiguous.
  if exists (select 1 from core.sites where tenant_id = v_tenant_a and code = 'E2E-QA1-01'
             and id <> 'e2e00000-0000-4000-8000-0000000000a1'::uuid) then
    raise exception 'e2e_seed_refused: code E2E-QA1-01 already exists in company A under another id';
  end if;
  if exists (select 1 from core.sites where tenant_id = v_tenant_b and code = 'E2E-C2-01'
             and id <> 'e2e00000-0000-4000-8000-0000000000b1'::uuid) then
    raise exception 'e2e_seed_refused: code E2E-C2-01 already exists in company B under another id';
  end if;

  -- 6. Report the cluster fingerprint so the operator can record it, and enforce it when one is supplied.
  begin
    select system_identifier::text into v_sysid from pg_control_system();
  exception when others then
    v_sysid := null;
  end;
  if nullif(v_expect_sysid, '') is not null and v_sysid is distinct from v_expect_sysid then
    raise exception 'e2e_seed_refused: cluster system_identifier is %, expected %',
      coalesce(v_sysid, '<unreadable>'), v_expect_sysid;
  end if;

  raise notice 'e2e_seed_preflight_ok project_ref=% ledger=%/% system_identifier=%',
    v_ref, v_rows, v_head, coalesce(v_sysid, '<unreadable>');
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- THE FIXTURE: two active sites, stable ids, stable codes.
-- ---------------------------------------------------------------------------------------------------------------
insert into core.sites (id, tenant_id, name, code, city, status)
values
  (:'site_a'::uuid, :'tenant_a'::uuid, 'E2E Fixture Site A', 'E2E-QA1-01', 'Cairo', 'active'),
  (:'site_b'::uuid, :'tenant_b'::uuid, 'E2E Fixture Site B', 'E2E-C2-01', 'Cairo', 'active')
on conflict (id) do update
  set name = excluded.name,
      code = excluded.code,
      city = excluded.city,
      status = excluded.status
  where core.sites.tenant_id = excluded.tenant_id;

-- A site nobody can reach is useless to the journeys, so each company's active members are granted the site the way
-- the product does it (iam.site_access). granted_by is the company's own superadmin, or its first admin when it has
-- no superadmin. Members who already hold the row are left alone, which is what keeps this idempotent.
with grantor as (
  select tenant_id, user_id
  from (
    select m.tenant_id, m.user_id,
           row_number() over (partition by m.tenant_id order by
             case m.member_role when 'company_superadmin' then 0 when 'company_admin' then 1 else 2 end,
             m.created_at) as rn
    from iam.memberships m
    where m.tenant_id in (:'tenant_a'::uuid, :'tenant_b'::uuid)
      and m.status = 'active'
      and m.member_role in ('company_superadmin', 'company_admin')
  ) ranked where rn = 1
), targets as (
  select s.tenant_id, s.id as site_id, m.id as membership_id, g.user_id as granted_by
  from core.sites s
  join grantor g on g.tenant_id = s.tenant_id
  join iam.memberships m on m.tenant_id = s.tenant_id and m.status = 'active'
  where s.id in (:'site_a'::uuid, :'site_b'::uuid)
)
insert into iam.site_access (tenant_id, membership_id, site_id, granted_by, active)
select tenant_id, membership_id, site_id, granted_by, true from targets
on conflict (tenant_id, membership_id, site_id) do nothing;

-- ---------------------------------------------------------------------------------------------------------------
-- WHAT LANDED: verify it is what was asked for, then print the reviewable result.
-- ---------------------------------------------------------------------------------------------------------------
do $$
declare v_tenant uuid;
begin
  select tenant_id into v_tenant from core.sites where id = 'e2e00000-0000-4000-8000-0000000000a1';
  if v_tenant is distinct from current_setting('e2e.tenant_a')::uuid then
    raise exception 'e2e_seed_refused: site A id is held by tenant %, expected %',
      v_tenant, current_setting('e2e.tenant_a');
  end if;
  select tenant_id into v_tenant from core.sites where id = 'e2e00000-0000-4000-8000-0000000000b1';
  if v_tenant is distinct from current_setting('e2e.tenant_b')::uuid then
    raise exception 'e2e_seed_refused: site B id is held by tenant %, expected %',
      v_tenant, current_setting('e2e.tenant_b');
  end if;
  if not exists (select 1 from iam.site_access
                 where tenant_id = current_setting('e2e.tenant_a')::uuid
                   and site_id = 'e2e00000-0000-4000-8000-0000000000a1'::uuid and active) then
    raise exception 'e2e_seed_refused: no active site_access row was written for site A (does company A have an active admin?)';
  end if;
  if not exists (select 1 from iam.site_access
                 where tenant_id = current_setting('e2e.tenant_b')::uuid
                   and site_id = 'e2e00000-0000-4000-8000-0000000000b1'::uuid and active) then
    raise exception 'e2e_seed_refused: no active site_access row was written for site B (does company B have an active admin?)';
  end if;
end $$;

select s.tenant_id, t.name as company, s.id as site_id, s.code, s.name as site_name, s.status,
       (select count(*) from iam.site_access sa where sa.tenant_id = s.tenant_id and sa.site_id = s.id and sa.active)
         as members_with_access
from core.sites s
join core.tenants t on t.id = s.tenant_id
where s.id in (:'site_a'::uuid, :'site_b'::uuid)
order by s.code;
