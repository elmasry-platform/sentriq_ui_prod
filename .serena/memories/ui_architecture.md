# Production Frontend Architecture (`sentriq_ui_prod`)

- **Framework & Build**: Next.js 16 (App Router) exported as static assets (`out/`). Requires `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_BACKEND_URL` verified in `lib/portal/env-check.mjs` and `next.config.mjs`.
- **Shell & Routing**:
  - `components/platform/shell.tsx` (`PlatformShell`): enforces role expectations (`owner`, `subowner`, `superadmin`, `admin`, `employee`), active tenant membership, and portal copy/direction (`en` LTR / `ar` RTL via `lib/portal/i18n` & `lib/portal/copy.ts`).
  - Portal routes under `app/portal/`:
    - Platform owner/sub-owner: `owner`, `owner/access`, `owner/operators`, `owner/invitations`, `subowner`, `subowner/access`, `subowner/invitations`.
    - Company operator: `superadmin`, `superadmin/access`, `superadmin/entitlements`, `superadmin/invitations`, `admin`, `employee`.
    - HSE modules: `dashboard`, `forms`, `inspections`, `findings`, `actions`, `reports`.
- **Members Capability Editor**: `components/portal/members.tsx` maps simplified capability groups (`hse.dashboard`, `hse.inspections`, `hse.forms`, `hse.findings`, `hse.actions`, `hse.reports`) onto `iam.permission_catalog` keys via `rpc("set_member_permission_decision")` / `rpc("clear_member_permission_decision")`.
