-- E2E site fixture for the Findings and Corrective Actions journeys.
--
-- WHAT THIS IS
--   A TEST-only data fixture, not a migration. It creates exactly two rows in core.sites (one per dedicated E2E
--   company) and iam.site_access rows for an EXPLICIT list of journey memberships. It changes no schema, no function,
--   no policy, no role and no permission, and it never touches the Nile Food demo tenant.
--
-- WHY IT EXISTS
--   Both dedicated E2E companies hold users, a published form template and nothing else. An inspection cannot be
--   started without a site: the database refuses a sync start op with reason site_access_lost, and GET /v1/sites
--   returns []. There is no create-site route in the backend, api.sites is not exposed to PostgREST, and the portal
--   has no site screen, so a data fixture is the only path.
--
-- DATABASE IDENTITY IS PROVEN, NOT ASSUMED
--   A project-ref variable on the command line is not proof of which database was reached, so this file refuses to
--   write unless all of the following hold, and it refuses when any of them is unknown:
--     1. current_user is postgres or supabase_admin.
--     2. The cluster fingerprint pg_control_system().system_identifier equals the value supplied in
--        e2e.expected_system_identifier. When that value is absent the seed REFUSES: an unverified cluster is not
--        "probably fine", it is unknown.
--     3. The migration ledger is exactly the set TEST carries (row count and head version).
--     4. api.v_sites exists, so the release migrations are applied.
--     5. Both target companies exist, are active, are distinct, and neither is the demo tenant.
--     6. The reserved site codes are not already held by a different row id.
--   The shell runner adds the transport-level checks the database cannot make for itself: the connection host and the
--   pooler user must both name the TEST project ref, and the connection string must not mention prod.
--
-- HOW IT RUNS
--   Through supabase/e2e/seed_sites.sh, which does the shell-side preflight and then calls psql with:
--     -v project_ref=... -v tenant_a=... -v tenant_b=... -v memberships=... -v expected_system_identifier=...
--   The file lives outside supabase/migrations, and supabase/config.toml keeps [db.seed] enabled = false, so neither
--   `supabase db push` nor `supabase db reset` ever picks it up.
--
-- IDEMPOTENCY
--   Fixture key: the pair (tenant_id, code), with the codes E2E-QA1-01 and E2E-C2-01 reserved for this fixture and
--   the row ids fixed literals. A second run updates the same two rows with identical values and inserts nothing; the
--   site_access insert is keyed by (tenant_id, membership_id, site_id) and inserts nothing it already wrote.

\set ON_ERROR_STOP on
\set site_a 'e2e00000-0000-4000-8000-0000000000a1'
\set site_b 'e2e00000-0000-4000-8000-0000000000b1'

-- Every value below comes from the runner. psql leaves an undefined :'name' as literal text, so a missing one fails
-- the first statement instead of quietly seeding the wrong thing.
select set_config('e2e.project_ref', :'project_ref', false),
       set_config('e2e.expected_system_identifier', :'expected_system_identifier', false),
       set_config('e2e.tenant_a', :'tenant_a', false),
       set_config('e2e.tenant_b', :'tenant_b', false),
       set_config('e2e.memberships', :'memberships', false);

-- ---------------------------------------------------------------------------------------------------------------
-- PREFLIGHT: refuse on any mismatch, and refuse on any unknown. Nothing is written before it passes.
-- ---------------------------------------------------------------------------------------------------------------
do $$
declare
  v_ref          text := current_setting('e2e.project_ref', true);
  v_expect_sysid text := nullif(current_setting('e2e.expected_system_identifier', true), '');
  v_tenant_a     uuid := current_setting('e2e.tenant_a')::uuid;
  v_tenant_b     uuid := current_setting('e2e.tenant_b')::uuid;
  v_memberships  text := nullif(current_setting('e2e.memberships', true), '');
  v_forbidden    uuid := 'c9c55555-2c22-437d-b285-718f02e16ead'::uuid;
  v_expected_ref constant text := 'ekwimtbmfouiobjwpuev';
  v_expected_rows constant int := 123;
  v_expected_head constant text := '202612050007';
  v_rows int; v_head text; v_name text; v_status text; v_sysid text; v_bad text;
begin
  -- 1. Privileged fixture setup only.
  if current_user not in ('postgres', 'supabase_admin') then
    raise exception 'e2e_seed_refused: must run as postgres or supabase_admin, current_user is %', current_user;
  end if;

  -- 2. Cluster identity. Without the expected fingerprint there is no proof of WHICH database this is, so refuse.
  if v_expect_sysid is null then
    raise exception 'e2e_seed_refused: no expected cluster fingerprint supplied. Read it once from the TEST project with "select system_identifier from pg_control_system()" and pass it as -v expected_system_identifier=... . Refusing to write to an unidentified database.';
  end if;
  begin
    select system_identifier::text into v_sysid from pg_control_system();
  exception when others then
    raise exception 'e2e_seed_refused: could not read pg_control_system().system_identifier, so the cluster cannot be identified';
  end;
  if v_sysid is distinct from v_expect_sysid then
    raise exception 'e2e_seed_refused: cluster fingerprint is %, expected %', v_sysid, v_expect_sysid;
  end if;

  -- 3. The project ref the runner read from the connection must be the TEST one. This is a corroborating check, not
  --    the proof: the proof is the fingerprint above.
  if v_ref is distinct from v_expected_ref then
    raise exception 'e2e_seed_refused: project_ref is %, expected %', coalesce(v_ref, '<unset>'), v_expected_ref;
  end if;

  -- 4. The release must be applied, and exactly the ledger TEST carries.
  select count(*), max(version) into v_rows, v_head from supabase_migrations.schema_migrations;
  if v_rows <> v_expected_rows or v_head is distinct from v_expected_head then
    raise exception 'e2e_seed_refused: migration ledger is % rows with head %, expected % rows with head %',
      v_rows, coalesce(v_head, '<none>'), v_expected_rows, v_expected_head;
  end if;
  if to_regclass('api.v_sites') is null then
    raise exception 'e2e_seed_refused: api.v_sites is missing, this database does not carry the release';
  end if;

  -- 5. Both companies must exist, be active, differ, and never be the demo tenant.
  if v_tenant_a = v_forbidden or v_tenant_b = v_forbidden then
    raise exception 'e2e_seed_refused: a target tenant is the Nile Food demo tenant; this fixture never writes there';
  end if;
  if v_tenant_a = v_tenant_b then
    raise exception 'e2e_seed_refused: the two target tenants are the same uuid';
  end if;
  select name, status into v_name, v_status from core.tenants where id = v_tenant_a;
  if v_name is null then raise exception 'e2e_seed_refused: company A % does not exist', v_tenant_a; end if;
  if v_status <> 'active' then raise exception 'e2e_seed_refused: company A % is %', v_tenant_a, v_status; end if;
  select name, status into v_name, v_status from core.tenants where id = v_tenant_b;
  if v_name is null then raise exception 'e2e_seed_refused: company B % does not exist', v_tenant_b; end if;
  if v_status <> 'active' then raise exception 'e2e_seed_refused: company B % is %', v_tenant_b, v_status; end if;

  -- 6. Reserved codes must not be held by a different row id.
  if exists (select 1 from core.sites where tenant_id = v_tenant_a and code = 'E2E-QA1-01'
             and id <> 'e2e00000-0000-4000-8000-0000000000a1'::uuid) then
    raise exception 'e2e_seed_refused: code E2E-QA1-01 already exists in company A under another id';
  end if;
  if exists (select 1 from core.sites where tenant_id = v_tenant_b and code = 'E2E-C2-01'
             and id <> 'e2e00000-0000-4000-8000-0000000000b1'::uuid) then
    raise exception 'e2e_seed_refused: code E2E-C2-01 already exists in company B under another id';
  end if;

  -- 7. Least privilege: the membership list is explicit, never "everyone in the company". Every listed membership
  --    must exist, be active, and belong to one of the two target companies.
  if v_memberships is null then
    raise exception 'e2e_seed_refused: no membership list supplied. Pass -v memberships=<uuid>,<uuid>,... naming the journey memberships that may reach these sites.';
  end if;
  if v_memberships !~ '^[0-9a-fA-F-]{36}(,[0-9a-fA-F-]{36})*$' then
    raise exception 'e2e_seed_refused: the membership list is not a comma separated list of uuids';
  end if;
  select string_agg(m, ', ') into v_bad
  from unnest(string_to_array(v_memberships, ',')) as m
  where not exists (
    select 1 from iam.memberships ms
    where ms.id = m::uuid and ms.status = 'active' and ms.tenant_id in (v_tenant_a, v_tenant_b)
  );
  if v_bad is not null then
    raise exception 'e2e_seed_refused: these memberships are missing, not active, or outside the two companies: %', v_bad;
  end if;

  raise notice 'e2e_seed_preflight_ok cluster=% ref=% ledger=%/% memberships=%',
    v_sysid, v_ref, v_rows, v_head, v_memberships;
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

-- Access goes only to the memberships named on the command line, and only for the site of their own company.
-- granted_by is that company's own superadmin, else its earliest admin.
with grantor as (
  select tenant_id, user_id from (
    select m.tenant_id, m.user_id,
           row_number() over (partition by m.tenant_id order by
             case m.member_role when 'company_superadmin' then 0 when 'company_admin' then 1 else 2 end,
             m.created_at) as rn
    from iam.memberships m
    where m.tenant_id in (:'tenant_a'::uuid, :'tenant_b'::uuid)
      and m.status = 'active' and m.member_role in ('company_superadmin', 'company_admin')
  ) ranked where rn = 1
), wanted as (
  select unnest(string_to_array(:'memberships', ','))::uuid as membership_id
), targets as (
  select s.tenant_id, s.id as site_id, m.id as membership_id, g.user_id as granted_by
  from core.sites s
  join grantor g on g.tenant_id = s.tenant_id
  join wanted w on true
  join iam.memberships m on m.id = w.membership_id and m.tenant_id = s.tenant_id and m.status = 'active'
  where s.id in (:'site_a'::uuid, :'site_b'::uuid)
)
insert into iam.site_access (tenant_id, membership_id, site_id, granted_by, active)
select tenant_id, membership_id, site_id, granted_by, true from targets
on conflict (tenant_id, membership_id, site_id) do nothing;

-- ---------------------------------------------------------------------------------------------------------------
-- WHAT LANDED: verify, then print the reviewable result.
-- ---------------------------------------------------------------------------------------------------------------
do $$
declare v_tenant uuid; v_expected int;
begin
  select tenant_id into v_tenant from core.sites where id = 'e2e00000-0000-4000-8000-0000000000a1';
  if v_tenant is distinct from current_setting('e2e.tenant_a')::uuid then
    raise exception 'e2e_seed_refused: site A id is held by tenant %, expected %', v_tenant, current_setting('e2e.tenant_a');
  end if;
  select tenant_id into v_tenant from core.sites where id = 'e2e00000-0000-4000-8000-0000000000b1';
  if v_tenant is distinct from current_setting('e2e.tenant_b')::uuid then
    raise exception 'e2e_seed_refused: site B id is held by tenant %, expected %', v_tenant, current_setting('e2e.tenant_b');
  end if;

  -- Exactly one access row per listed membership that belongs to each site's own company, and nothing else.
  select count(*) into v_expected from iam.memberships m
   where m.id = any (string_to_array(current_setting('e2e.memberships'), ',')::uuid[])
     and m.status = 'active' and m.tenant_id = current_setting('e2e.tenant_a')::uuid;
  if (select count(*) from iam.site_access where site_id = 'e2e00000-0000-4000-8000-0000000000a1' and active) <> v_expected then
    raise exception 'e2e_seed_refused: site A has % active access rows, expected exactly the % listed memberships of company A',
      (select count(*) from iam.site_access where site_id = 'e2e00000-0000-4000-8000-0000000000a1' and active), v_expected;
  end if;
  if exists (select 1 from iam.site_access sa join iam.memberships m on m.id = sa.membership_id
              where sa.site_id in ('e2e00000-0000-4000-8000-0000000000a1','e2e00000-0000-4000-8000-0000000000b1')
                and sa.membership_id <> all (string_to_array(current_setting('e2e.memberships'), ',')::uuid[])) then
    raise exception 'e2e_seed_refused: a site_access row exists for a membership that is not on the list';
  end if;
end $$;

select s.tenant_id, t.name as company, s.id as site_id, s.code, s.name as site_name, s.status,
       (select count(*) from iam.site_access sa where sa.tenant_id = s.tenant_id and sa.site_id = s.id and sa.active)
         as members_with_access
from core.sites s
join core.tenants t on t.id = s.tenant_id
where s.id in (:'site_a'::uuid, :'site_b'::uuid)
order by s.code;
