# SENTRIQ Production Frontend (`sentriq_ui_prod`) — Core Memory

- **Repository**: `elmasry-platform/sentriq_ui_prod` (Next.js 16.4.6 App Router, `output: "export"` static build -> Cloudflare Pages)
- **CRITICAL IDENTITY RULE**: This is the ONLY production UI. `elmasry-platform/sentriq_ui` is a demo/reference repo and must NEVER be modified or treated as production.
- **DEPLOY SAFETY RULE**: Pushing/merging to `main` triggers `.github/workflows/deploy-staging.yml` to deploy to Cloudflare Pages (`sentriq-staging-ui`). Only merge with explicit Owner authorization and green CI on the exact head. Integration PR #31 (`feat/findings-and-actions-ui`) contains #29, #30 and #32 (merged into it by a merge commit); do not merge those separately.
- **Shared Cross-Repo Memory**: `../.serena/memories/core.md` (covers DB `sentriq` + Backend `sentriq_backend` + Owner locks A1/B1/C1-C3).

## Focused Memories
- `mem:ui_architecture` — App Router pages, static export build config, RTL EN/AR support, portal role routing.
- `mem:ui_api_and_contracts` — Backend REST client, Supabase PostgREST wrapper, `lib/server/contract-types.ts`, findings/actions & sites integration.
- `mem:ui_auth_and_authorization` — Supabase session + AAL2 MFA check, `/v1/authorize` capability & site-scoped permission gates, member access UI.
- `mem:ui_testing_and_ci` — Node `--experimental-strip-types` test runner, typecheck/build gates, `.github/workflows/ci.yml` (`checks` vs secret-gated `journey`), `deploy-staging.yml`.

- **Baseline commits (verified 2026-12-13)**: DB `sentriq` main `d8eba18` (migrations through `202612050007` applied to recovera); Backend `sentriq_backend` main `019fea8` (PR #22 findings/actions API); UI main `ded7784` before the #31 integration merge. Backend deployment to staging is handled outside this repo (Vercel) and must be verified before relying on it.
