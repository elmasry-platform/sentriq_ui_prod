# SENTRIQ staging E2E: Findings and Corrective Actions

Two real journeys for the findings/actions release, written for the framework already in `sentriq_ui_prod`
(`tests-e2e/*.journey.mjs`, plain node + playwright-core, real backend, no mocks), the site fixture they need, and the
CI change that makes a missing credential a red job instead of a green skip.

## Files

| File | What it is |
| --- | --- |
| `tests-e2e/findings-actions.journey.mjs` | The writing journey: inspection to finding with derivation and retry idempotency, action create, transitions, stale revision, comment, history, dashboard and reports, permission denial, tenant isolation. |
| `tests-e2e/findings-actions-read.journey.mjs` | The read-only journey, kept separate: three real sessions (company A, company B, a restricted account of A), two-way tenant isolation against both companies' real ids, the permission denial, register and filters, dashboard and reports compared exactly, and the portal screens in English and Arabic. Writes nothing. |
| `tests-e2e/seed_sites.sql` | The TEST-only site fixture. Not executed. See `SEED_REVIEW.md`. |
| `tests-e2e/seed_sites.sh` | Its runner and shell preflight. Dry run by default. |
| `tests-e2e/SEED_REVIEW.md` | Expected rows, idempotency key, second-run behaviour, preflight, rollback. |

Its eventual home for the seed is the database repo (`sentriq`, `supabase/e2e/`); it travels in this PR so the journeys
and their fixture are reviewed together.

## Sessions

Each journey opens its own real sign-in per company. Nothing falls back to one account, and no check is reported as
covered when the account behind it was the same one.

| Session | Credentials, or a captured storage state | Who it must be |
| --- | --- | --- |
| company A | `E2E_EMAIL` + `E2E_PASSWORD`, or `E2E_STORAGE_STATE` | an account of company A that may manage findings and actions |
| company B | `E2E_B_EMAIL` + `E2E_B_PASSWORD`, or `E2E_B_STORAGE_STATE` | an account of company B, a different TEST company |
| restricted | `E2E_RESTRICTED_EMAIL` + `E2E_RESTRICTED_PASSWORD`, or `E2E_RESTRICTED_STORAGE_STATE` | an account of company A that does NOT hold `hse.actions.manage` |

### Two routes, one requirement

A session may be established two ways, and CI accepts either: the account's credentials, or a Playwright storage state
captured once from a real sign-in. There is no third route and no fallback.

| Identity | Credentials | Storage state (CI secret) | Local path |
| --- | --- | --- | --- |
| company A | `E2E_EMAIL` + `E2E_PASSWORD` | `E2E_STORAGE_STATE_JSON` | `E2E_STORAGE_STATE` |
| company B | `E2E_B_EMAIL` + `E2E_B_PASSWORD` | `E2E_B_STORAGE_STATE_JSON` | `E2E_B_STORAGE_STATE` |
| restricted | `E2E_RESTRICTED_EMAIL` + `E2E_RESTRICTED_PASSWORD` | `E2E_RESTRICTED_STORAGE_STATE_JSON` | `E2E_RESTRICTED_STORAGE_STATE` |

The gate requires one of the two for **each** of the three identities and fails the job when any one of them has
neither. A storage state is a session, not a mock: the browser is still the deployed UI, the backend is still the real
staging one, and no assertion changes. A storage state secret is JSON text, so the workflow writes it to a file and
validates that it parses and carries a session before any journey runs; a malformed one fails by name rather than
producing a browser with no session.

A captured session expires. When it does, the job goes red on a real assertion (no token, or a 401), which is the
honest outcome; it never passes by skipping.

The read journey opens all three. The write journey opens company A and company B, and uses a third, restricted context of its own for the denial check.

## Environment, and where each value is used

| Variable | Used by | For what |
| --- | --- | --- |
| `E2E_BASE_URL` | both journeys | the deployed UI origin the browser drives |
| `E2E_BACKEND_URL` | both journeys | the backend every API assertion calls |
| `E2E_TENANT_ID` | both journeys | company A's tenant, on every scoped call |
| `E2E_TENANT_B_ID` | both journeys | company B's tenant, for the isolation attempts and the foreign site filter |
| `E2E_A_FINDING_ID`, `E2E_A_ACTION_ID` | read journey | the real company A records company B must fail to reach |
| `E2E_B_FINDING_ID`, `E2E_B_ACTION_ID` | both journeys | the real company B records company A must fail to reach |
| `E2E_SITE_ID` | write journey | the site the inspection is started on |
| `E2E_TEMPLATE_ID`, `E2E_FINDING_QUESTION_ID`, `E2E_FINDING_CHOICE_ID` | write journey | the published template and the answer that derives a finding |
| `E2E_OWNER_MEMBERSHIP_ID` | write journey | the membership the action is assigned to |
| `E2E_EMAIL`, `E2E_PASSWORD`, `E2E_B_EMAIL`, `E2E_B_PASSWORD`, `E2E_RESTRICTED_EMAIL`, `E2E_RESTRICTED_PASSWORD` | both journeys | the three real sign-ins |
| `E2E_STORAGE_STATE`, `E2E_B_STORAGE_STATE`, `E2E_RESTRICTED_STORAGE_STATE` | both journeys | a Playwright storage state file, the alternative to the credentials above, for a run that must not hold a password |
| `E2E_STORAGE_STATE_JSON`, `E2E_B_STORAGE_STATE_JSON`, `E2E_RESTRICTED_STORAGE_STATE_JSON` | the CI job | the same three states as secret text; the workflow writes each to a file and points the matching path variable at it |
| `E2E_SUPABASE_URL`, `E2E_SUPABASE_ANON_KEY` | both journeys | the TEST project REST base and its anon key, for the direct PostgREST reads that prove RLS row by row. Read from the environment; nothing is scraped out of a frontend bundle any more. |
| `E2E_SHOTS` | both journeys | screenshot folder for the evidence |
| `E2E_NO_RELAY` | both journeys | `1` for the deployed origin, which the backend already allows for CORS |
| `CHROME_PATH` | both journeys | browser executable, default `/usr/bin/google-chrome` |

A missing value exits `2` with its name. A missing fixture fails the step that needed it. There is no warning path and
no skipped assertion.

## Two-way tenant isolation: exactly what each direction attempts

Both journeys open their own session per company and never share a token (the write journey also asserts the two tokens differ, so one account cannot masquerade as two). Neither direction uses a fabricated id: each reaches for a record the other company really owns. None of it has run yet, because the secrets do not exist; this is the plan the first green run has to execute.

| Direction | Session | Requests, all with that session's own token | Expected |
| --- | --- | --- | --- |
| A -> B | company A | `GET /v1/findings?tenantId=<B>`, `GET /v1/findings?tenantId=<B>&inspectionId=<B finding>` | zero rows |
| A -> B | company A | `GET /v1/actions/<E2E_B_ACTION_ID>?tenantId=<B>`, `PATCH /v1/actions/<E2E_B_ACTION_ID>` | non-200; the write is refused |
| A -> B | company A | `GET /v1/dashboard?tenantId=<B>`, `GET /v1/reports/actions?tenantId=<B>`, `GET /v1/reports/findings?tenantId=<A>&siteId=<B>` | findingsTotal 0, zero report rows |
| A -> B | company A | PostgREST `v_sites?workspaceId=eq.<B>` with A's own token | `[]` |
| B -> A | company B | `GET /v1/findings?tenantId=<A>`, `GET /v1/findings?tenantId=<A>&inspectionId=<A finding>` | zero rows |
| B -> A | company B | `GET /v1/actions/<E2E_A_ACTION_ID>?tenantId=<A>`, `PATCH /v1/actions/<E2E_A_ACTION_ID>`, `POST /v1/actions` inside A | non-200 / 4xx; nothing created |
| B -> A | company B | `GET /v1/dashboard?tenantId=<A>` | findingsTotal 0 |
| B -> A | company B | PostgREST `v_sites?workspaceId=eq.<A>` with B's own token | `[]` |
| none | no session | the same endpoints with no `Authorization` header | 401 |

The write journey proves A -> B with B's real ids before it writes anything, and B -> A with the finding and the action it has just created, so the ids are provably real. The read journey does the same against the configured ids and adds the `PATCH` and `POST` refusals.

## Fixtures the journeys need

- **Company A** with a site (from the seed), a published template whose answer derives a finding, one real finding and
  one real action, and an owner membership.
- **Company B** with a real finding and a real action of its own. Without them the two-way isolation cannot be tested
  in the A-to-B direction, and the read journey fails by name rather than pretending one direction covers both.
- **A restricted account of company A** that genuinely lacks `hse.actions.manage`.

## Rows written by the journey persist, on purpose

The write journey creates real rows: one inspection, the finding the database derives from it, one action, and the
updates and comment that follow. They stay. `hse.action_updates` is append-only by trigger, so the chain cannot be
deleted, and weakening an audit guard to tidy up test data would be a worse trade than leaving the rows.

Every one of them is identifiable instead: the inspection title starts with `E2E-FINDINGS`, and the finding and the
action hang off it by `inspection_id` and `finding_id`, both of which the journey asserts on every run. A reader, a
report or a reviewer can therefore tell an E2E row from real work at a glance, and no cleanup is attempted.

## Known blocker: the backend refuses the tenant header from the browser

Measured on 2026-12-16 against the deployed backend. Its CORS preflight answers
`access-control-allow-headers: authorization,content-type` for the deployed UI origin and nothing else
(`src/cors.ts`, `allowedHeaders`). Any request carrying `x-tenant-id` therefore dies at preflight, and the endpoints
that require that context cannot be reached from a browser at all: `GET /v1/sites` and `GET /v1/me/capabilities`
answer `400 invalid_tenant_id` without it and cannot be sent with it.

These journeys are written to pass tenant context in the query string, so they are not affected. The deployed UI is:
screens that need a site list or the capability envelope cannot load until the backend allows the header. That is a
backend change (add `x-tenant-id` to `allowedHeaders`), not something this branch can work around.

## Known fixture blocker: the permission matrix in QA Co 1

Checked on 2026-12-13 with real sessions, before writing any assertion, and re-measured on 2026-12-16: unchanged.

- `POST /v1/authorize` returns `{"allowed":false}` for **every** permission key tried (`hse.findings.read`,
  `hse.actions.read`, `hse.dashboard.read`, `hse.findings.manage`, `hse.actions.manage`,
  `hse.actions.manage`), for the company_admin account as well as for an employee. So the tenant does not carry the
  role and permission configuration the release expects, and the endpoint cannot be used to tell "allowed" from "not
  configured".
- `POST /v1/actions` with a non-existent finding id returns **404 `finding_not_found`** for both accounts, so a 404
  says nothing about permission: the finding is looked up before the guard speaks. That is exactly why the restricted
  check asserts **403** and fails on 404.

Consequence: until company A has its role and permission grants (roles, published role versions, membership role
assignments, and the HSE permission keys), the "authorized create" half of the write journey will be refused, and the
restricted-account denial cannot be distinguished from "nobody has any permission". That fixture is a decision, not
something these journeys should invent.

## Running them by hand

```bash
E2E_BASE_URL=https://sentriq-staging-ui.pages.dev \
E2E_BACKEND_URL=https://sentriq-backend-staging.vercel.app \
E2E_TENANT_ID=<company A> E2E_TENANT_B_ID=<company B> \
E2E_A_FINDING_ID=<id> E2E_A_ACTION_ID=<id> E2E_B_FINDING_ID=<id> E2E_B_ACTION_ID=<id> \
E2E_EMAIL=<fixture> E2E_PASSWORD=<fixture> \
E2E_B_EMAIL=<fixture> E2E_B_PASSWORD=<fixture> \
E2E_RESTRICTED_EMAIL=<fixture> E2E_RESTRICTED_PASSWORD=<fixture> \
E2E_NO_RELAY=1 E2E_SHOTS=e2e-out \
node tests-e2e/findings-actions-read.journey.mjs
```

`E2E_NO_RELAY=1` is correct for the deployed origin: the backend already lists it, so the browser talks to the backend
directly, CORS and all. The relay inside the journeys exists only for a run served from localhost.

## The derivation contract the write journey asserts

From migration `202612050004` (`inspection_derive_findings`): a `single_select` choice with `finding: true` and
`score: 0` derives a `critical` finding, a `multi_select` choice with `finding: true` derives a `high` one, and a
`boolean` question with `config.findingOn: true` answered `false` derives a `medium` one. The description is the choice
label (or the boolean's `noLabel`).

A published template with exactly that shape already exists in QA Co 1, created through the real forms API on
2026-12-13 and published by the approver account: template `4644d3d9-93d3-48f9-add9-0921da8c9c48`, question `q1`,
failing choice `c_bad`.
