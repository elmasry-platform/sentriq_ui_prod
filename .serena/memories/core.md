# SENTRIQ Production Frontend (`elmasry-platform/sentriq_ui_prod`) — Core Memory (V1 Closeout, 2026-12-26)

- **Repository**: `elmasry-platform/sentriq_ui_prod` (Next.js 16.4.6 App Router, `output: "export"` static build -> Cloudflare Pages `sentriq-staging-ui`).
- **CRITICAL IDENTITY RULE**: This is the ONLY production UI. `elmasry-platform/sentriq_ui` is a demo/reference repo and must NEVER be modified or treated as production.
- **`main` Baseline**: `205762e5a4bfe076603753f352e1ba6f254ff1b1` (`scripts/write-version.mjs` writes `/version.json` before static export; `lib/portal/env-check.mjs` refuses `service_role` keys in `NEXT_PUBLIC_SUPABASE_ANON_KEY`).
- **DEPLOY SAFETY LOCK**: Merging/pushing to `main` triggers Cloudflare Pages GitHub integration (`https://sentriq-staging-ui.pages.dev`) and `.github/workflows/deploy-staging.yml`. NEVER merge to `main` without explicit Owner release authorization and Backend live verification.
- **V1 Release Candidate PRs (Open, Awaiting Owner Release Authorization)**:
  - PR `#93` (`ci/deploy-guard` @ `6c3052d2`) — `.github/workflows/main-is-live.yml` verifying `/version.json` matches `main`.
  - PR `#94` (`feat/suspended-company-screen` @ `5be6152e`) — suspended-company screen & error state (`lib/sentriq/journey/suspended.ts`; pairs with DB `#111` & BE `#72`).
  - PR `#95` (`fix/sec-06-report-export-capability` @ `d7c5d418`) — **SEC-06**: gates HSE report exports on `hse.reports.read` via `allowsForSite()`, tolerates 403 on overview dashboard call in Reports (**merge ONLY after Backend `#71` is live on Vercel staging**).
- **Other Open PRs (Post-V1 / Secret-Gated)**:
  - PR `#39` (`test/findings-actions-staging-e2e` @ `72c85389`) — real staging E2E failing on CI because staging `E2E_*` secrets are intentionally absent.
  - Dependabot `#33`–`#38` — deferred Post-V1.
- **V1 Scope Freeze**: Priority 1 (`app/platform/*`, `app/company/*`), 2 (`app/hse/library`, `forms`, `inspections`), and 3 (`app/hse/findings`, `actions`, `overview`, `reports`) are implemented. Phase 4 (`app/hse/hazards-risk`) and Phase 5 (`app/hse/incidents`) render honest disabled `PlannedModule` roadmap screens.
- **Shared Cross-Repo Memory**: `../.serena/memories/core.md`.

## Focused Memories
- `mem:ui_architecture`
- `mem:ui_api_and_contracts`
- `mem:ui_auth_and_authorization`
- `mem:ui_testing_and_ci`
