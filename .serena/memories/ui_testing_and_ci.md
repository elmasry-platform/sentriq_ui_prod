# Frontend Testing, CI & Staging Deployment (`sentriq_ui_prod`)

- **Local Verification Commands**:
  - `pnpm typecheck` (`tsc --noEmit`)
  - `pnpm test` (`node --experimental-strip-types --test ...` across all 30 registered `*.test.ts` suites; do NOT inject placeholder `NEXT_PUBLIC_*` env vars into `pnpm test` because `lib/security/headers.test.ts` expects those unset or real URLs — 1 `connect-src` subtest skips cleanly when unset).
  - `NEXT_PUBLIC_SUPABASE_URL=https://example.invalid NEXT_PUBLIC_SUPABASE_ANON_KEY=ci-placeholder NEXT_PUBLIC_BACKEND_URL=https://example.invalid pnpm build` (Next.js static export into `out/`).
- **CI Workflow (`.github/workflows/ci.yml`)**:
  - `checks` job: runs `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm test`, `pnpm audit --prod --audit-level=high`, and `pnpm build` (placeholder env vars).
  - `journey` job (`needs: checks`): runs `tests-e2e/forms-builder.journey.mjs` against a real staging backend ONLY when `E2E_EMAIL`, `E2E_PASSWORD`, `E2E_SUPABASE_URL`, `E2E_SUPABASE_ANON_KEY`, `E2E_BACKEND_URL` secrets exist. When absent, emits an explicit `::notice::` annotation (added for `F-UI-03`) rather than silently appearing as executed E2E.
- **Deployment Workflow (`.github/workflows/deploy-staging.yml`)**:
  - Automatically deploys to Cloudflare Pages (`sentriq-staging-ui`) on every push to `main`. NEVER merge unapproved PRs into `main`.
- **Integration**: PR #31 includes #29, #30 and #32 (CI notice for the skipped journey E2E, `photoRefs: Uuid[]`, `.serena/`). Dependabot #19-#23 were merged 2026-12-08 (`ded7784`); #33-#38 are open Dependabot bumps. Journey E2E is skipped unless `E2E_*` secrets are set; CI prints a notice when it is skipped.
