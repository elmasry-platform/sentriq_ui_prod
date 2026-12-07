# SENTRIQ Production Frontend (`sentriq_ui_prod`) — Core Memory

- **Repository**: `elmasry-platform/sentriq_ui_prod` (Next.js 16.4.6 App Router, `output: "export"` static build -> Cloudflare Pages)
- **CRITICAL IDENTITY RULE**: This is the ONLY production UI. `elmasry-platform/sentriq_ui` is a demo/reference repo and must NEVER be modified or treated as production.
- **DEPLOY SAFETY RULE**: Pushing/merging to `main` triggers `.github/workflows/deploy-staging.yml` to deploy to Cloudflare Pages (`sentriq-staging-ui`). Keep unapproved PRs open (`#29`, `#30`, `#31`, `chore/ci-contract-and-serena-memory`) until Owner sign-off.
- **Shared Cross-Repo Memory**: `../.serena/memories/core.md` (covers DB `sentriq` + Backend `sentriq_backend` + Owner locks A1/B1/C1-C3).

## Focused Memories
- `mem:ui_architecture` — App Router pages, static export build config, RTL EN/AR support, portal role routing.
- `mem:ui_api_and_contracts` — Backend REST client, Supabase PostgREST wrapper, `lib/server/contract-types.ts`, findings/actions & sites integration.
- `mem:ui_auth_and_authorization` — Supabase session + AAL2 MFA check, `/v1/authorize` capability & site-scoped permission gates, member access UI.
- `mem:ui_testing_and_ci` — Node `--experimental-strip-types` test runner, typecheck/build gates, `.github/workflows/ci.yml` (`checks` vs secret-gated `journey`), `deploy-staging.yml`.
