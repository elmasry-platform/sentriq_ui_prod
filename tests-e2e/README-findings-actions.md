# SENTRIQ staging E2E: Findings and Corrective Actions

Two real journeys for the findings/actions release, written for the framework already in `sentriq_ui_prod`
(`tests-e2e/*.journey.mjs`, plain node + playwright-core, real backend, no mocks), plus the CI change that makes a
missing credential a red job instead of a green skip.

Nothing here has been committed or pushed. Apply it yourself.

## Files

| File | What it is |
| --- | --- |
| `tests-e2e/findings-actions.journey.mjs` | The full journey: scenarios 1-6, including the writes (inspection submit, finding derivation, action create/update/comment/history). Needs the full fixture set below. |
| `tests-e2e/findings-actions-read.journey.mjs` | The read-only journey: authorization, tenant isolation, findings register and filters, dashboard and reports, and the three portal screens in English and Arabic/RTL. Writes nothing, so it can run against any TEST company that already holds data. |
| `ci-journey-jobs.patch.md` | The exact `ci.yml` change: fail instead of skip, the new secrets, the two new journey steps. |

Both journeys exit `0` on pass, `1` on a real assertion failure, and `2` when they cannot be attempted (a missing env
name is printed). They never skip a step silently and never substitute a mock.

## Running them by hand

```bash
# read-only, against the deployed staging UI and backend
E2E_BASE_URL=https://sentriq-staging-ui.pages.dev \
E2E_BACKEND_URL=https://sentriq-backend-staging.vercel.app \
E2E_TENANT_ID=<company A> E2E_TENANT_B_ID=<company B> E2E_B_ACTION_ID=<an action of company B> \
E2E_EMAIL=<fixture> E2E_PASSWORD=<fixture> E2E_NO_RELAY=1 E2E_SHOTS=e2e-out \
node tests-e2e/findings-actions-read.journey.mjs
```

The full journey takes the same variables plus `E2E_SITE_ID`, `E2E_TEMPLATE_ID`, `E2E_FINDING_QUESTION_ID`,
`E2E_FINDING_CHOICE_ID`, `E2E_OWNER_MEMBERSHIP_ID`.

`E2E_NO_RELAY=1` is correct for the deployed origin: the backend already lists it for CORS, so the browser talks to
the backend directly. The relay inside the journeys exists only for a run served from localhost.

## Fixtures the full journey needs

- **Company A** with a **site**, and a **published template** holding a question whose answer is flagged as a finding.
  The derivation contract (migration `202612050004`, `inspection_derive_findings`) is: a `single_select` choice with
  `finding: true` and `score: 0` derives a `critical` finding, a `multi_select` choice with `finding: true` derives a
  `high` one, and a `boolean` question with `config.findingOn: true` answered `false` derives a `medium` one. The
  finding's description is the choice label (or the boolean's `noLabel`).
- **An owner membership** in company A (a membership id, not a user id).
- **Company B**, a second TEST company, with at least one action, so the cross-tenant read can be attempted against a
  real id.

## What the TEST fixtures look like today (checked 2026-12-13)

- `hse-admin` (company_admin), `hse-inspector`, `hse-author`, `hse-approver`, `hse-reviewer1/2` are all members of
  **QA Co 1**, tenant `991c4017-5906-416c-9081-04d93923ca46`. That company has **no sites**, **no findings**, **no
  actions**, and one published template ("E2E published probe") whose only question is a `short_text`.
- `hse-company2` is an employee of tenant `8be466fa-897f-4c3a-a77b-b312926d5b8b`, which also has no sites, findings
  or actions.
- There is no way to create a site from any surface I can reach: `GET /v1/sites` exists, `POST /v1/sites` does not,
  `api.sites` is not exposed through PostgREST (`PGRST205: Could not find the table 'api.sites'`), and the portal has
  no site management screen. A `start` sync op without a site is rejected by the database with `site_access_lost`.

So scenarios 1 and 3 cannot run in the dedicated fixture tenant until a site fixture exists there. That is a fixture
gap, not a test that was skipped quietly: the full journey fails at scenario 1 with a named env var or with the
`site_access_lost` rejection.

## The template fixture that now exists (created 2026-12-13 through the real API)

In QA Co 1, published as version 1, both languages:

- template `E2E finding probe`, id `4644d3d9-93d3-48f9-add9-0921da8c9c48`
- question `q1` (`single_select`, "Panel cover intact?")
- choice `c_bad` ("Exposed live wire", `finding: true`, `score: 0`) -> the database derives a `critical` finding
- choice `c_ok` ("Covered", `finding: false`, `score: 10`)

So `E2E_TEMPLATE_ID=4644d3d9-93d3-48f9-add9-0921da8c9c48`, `E2E_FINDING_QUESTION_ID=q1`, `E2E_FINDING_CHOICE_ID=c_bad`.

Two things the form API insists on, learned by doing it: the definition needs both languages on the template title,
every section title, every question title and every choice label, and a question belongs to a section only when that
section's `questionIds` lists it (a `sectionId` on the question alone is not enough). Publishing also needs the
approver permission, which `hse-admin` does not hold; `hse-approver` does.

Still missing: a site in QA Co 1 (`E2E_SITE_ID`), and an action in company B for the by-id isolation check
(`E2E_B_ACTION_ID`).
