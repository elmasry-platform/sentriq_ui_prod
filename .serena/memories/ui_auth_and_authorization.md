# Frontend Auth, Env Guard & Capability Envelope (`sentriq_ui_prod`, 2026-12-26)

- **Build-Time Env Guard (`lib/portal/env-check.mjs`, enforced by `next.config.mjs`)**: Fails build if any `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, or `NEXT_PUBLIC_BACKEND_URL` is blank — AND refuses a JWT whose payload `role === "service_role"` so privileged keys can never ship to the browser.
- **Capability Envelope (`lib/sentriq/journey/capabilities.ts`)**:
  - Reads live `/v1/me/capabilities` (18 keys on `main`; 19 keys with `hse.reports.read` once Backend `#71` deploys).
  - SEC-06 PR `#95` replaces People `export` with `hse.reports.read` for `CAPABILITY.exportReports` and introduces `allowsForSite(envelope, key, siteId)` (a `site` row only unlocks its listed site UUIDs; unfiltered selection defers narrowing to the server).
- **Suspended Company UX (PR `#94`)**:
  - `lib/sentriq/journey/suspended.ts` distinguishes positive server-reported suspension from missing/unknown status so members see a clear suspended-company screen instead of empty registers. Enforcement remains DB RLS (`sentriq#111`) + Backend `SupabaseAuthGuard` (`sentriq_backend#72`).
- **Platform Console Read-Only Entry**: Platform Owners/Subowners enter companies through `POST /v1/platform/companies/:id/enter`, gated on active operator capability envelope (`platform.*` keys) rather than company membership.
- **AAL2 / MFA Policy Lock (`B1`)**: `require_aal2` stays disabled until operators enroll MFA factors.
- **No-Mock Guard**: `lib/no-mock.test.ts` ensures zero mock services, zero browser data stores (only language choice in `localStorage`), and zero `/app` or `/demo` routes.
