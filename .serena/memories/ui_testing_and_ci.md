# Frontend Testing, CI & Staging Deployment (`sentriq_ui_prod`, 2026-12-26)

- **Local Verification Commands**:
  - `rm -rf .next out` (when switching branches)
  - `pnpm typecheck` (`tsc --noEmit`)
  - `pnpm test` (`node --experimental-strip-types --test ...`; leave `NEXT_PUBLIC_*` unset so `lib/security/headers.test.ts` skips its single env-dependent `connect-src` subtest cleanly)
  - `NEXT_PUBLIC_SUPABASE_URL=https://example.invalid NEXT_PUBLIC_SUPABASE_ANON_KEY=ci-placeholder NEXT_PUBLIC_BACKEND_URL=https://example.invalid pnpm build` (exports 38 static routes into `out/`). Remove untracked `public/version.json` afterward.
- **Verified Counts (2026-12-26)**:
  - `main` (`205762e`): `262/263` passed (`1` skipped, `0` failed).
  - SEC-06 PR `#95` (`d7c5d418`): `264/265` passed (`1` skipped, `0` failed), 38 static routes built.
  - Combined V1 merge (`main` + `#93` + `#94` + `#95`): `269/270` passed (`1` skipped, `0` failed), 38 static routes built.
  - `pnpm audit --prod --audit-level=high`: **0 high/critical** (2 moderate advisories, deferred Post-V1).
- **CI Workflows**:
  - `.github/workflows/ci.yml`: `checks` job (typecheck, test, audit, build) + secret-gated `journey` job (emits notice when `E2E_*` secrets are absent). Note: open PR `#39` deliberately fails when secrets are missing.
  - `.github/workflows/deploy-staging.yml`: runs on `push` to `main` (builds with staging public env); Cloudflare Pages GitHub integration deploys `sentriq-staging-ui` (`https://sentriq-staging-ui.pages.dev`).
  - Open PR `#93` (`ci/deploy-guard`) adds `.github/workflows/main-is-live.yml` verifying `/version.json` matches `main`.
