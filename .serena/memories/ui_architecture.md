# Production Frontend Architecture (`sentriq_ui_prod`, 2026-12-26)

- **Framework & Static Export**: Next.js 16.4.6 App Router (`output: "export"`, `images.unoptimized: true`, 38 static routes). Build runs `node scripts/write-version.mjs && next build` (remember to remove untracked local `public/version.json` before switching/checking clean `main`).
- **Response Headers (`public/_headers`)**: Strict CSP (`connect-src 'self' https://ekwimtbmfouiobjwpuev.supabase.co https://sentriq-backend-staging.vercel.app`), `X-Frame-Options: DENY`, HSTS, `Permissions-Policy`, `Cache-Control: max-age=0, must-revalidate` for HTML, immutable cache for `/_next/static/*`.
- **Three Production Workspaces (`components/sentriq/journey/JourneyShell.tsx`)**:
  - Public / Auth: `/`, `/signin`, `/invite/accept`.
  - Platform Console (`app/platform/*`): `overview`, `companies`, `companies/detail`, `operators`, `invitations`, `access`, `audit`.
  - Company Workspace (`app/company/*`): `home`, `sites`, `org-units`, `people`, `engagements`, `access`, `entitlements`.
  - HSE Workspace (`app/hse/*`): `overview`, `library`, `library/detail`, `forms`, `forms/builder`, `inspections`, `inspections/new`, `inspections/runner`, `inspections/detail`, `findings`, `findings/detail`, `actions`, `actions/detail`, `reports`.
  - **Planned Post-V1 Placeholders**: `app/hse/hazards-risk/page.tsx` (Priority 4) and `app/hse/incidents/page.tsx` (Priority 5, last) both use `components/sentriq/journey/PlannedModule.tsx` with disabled controls and zero backend calls.
- **Bilingual EN/AR & RTL**: `lib/sentriq/journey/i18n.tsx`, `copy-ar-journey.ts`, `copy-ar-prototype.ts`, `lib/sentriq/copy-ar.ts`, `lib/portal/copy.ts` (parity verified by unit tests).
