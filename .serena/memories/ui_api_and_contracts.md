# Frontend API Integration & Typed Contracts (`sentriq_ui_prod`, 2026-12-26)

- **Primary Journey Client (`lib/sentriq/journey/api.ts`)**:
  - Calls NestJS Backend (`NEXT_PUBLIC_BACKEND_URL`) with bearer JWT and optional `X-Tenant-Id` / `tenantId`.
  - Covers `/v1/me`, `/v1/me/tenants`, `/v1/me/capabilities`, `/v1/platform/*` (companies, enter, status, entitlements, exceptions, operators, invitations, link, audit), `/v1/sites`, `/v1/org-units`, `/v1/people`, `/v1/engagements`, `/v1/access-rules`, `/v1/company-invitations`, `/v1/company/entitlements`, `/v1/company/exceptions`, `/v1/library/templates`, `/v1/forms/*`, `/v1/inspections/*`, `/v1/findings/*`, `/v1/actions/*`, `/v1/dashboard/company-home`, `/v1/dashboard/hse-overview`, `/v1/reports/definitions`, and `/v1/reports/:dataset.csv`.
  - Note: `app/invite/accept/page.tsx` calls Supabase RPC `accept_my_invitation` via `lib/portal/api.ts` (session-derived actor).
- **Direct Supabase Helper (`lib/portal/api.ts`)**: `select`/`rpc` with `Accept-Profile: api` / `Content-Profile: api`, 20s abort timeout, offline/timeout differentiation.
- **Retry & Timeout Discipline (`lib/server/client.ts`)**: `503 busy_retry` honors capped `Retry-After` (<= 60s) with single retry; `429`/`409` never auto-retry; write timeouts expose `outcomeUnknown: true`, `retrySafe: false` (except batched sync with `clientOpId`).
- **Contract Alignment**: `photoRefs: Uuid[]` in `lib/server/contract-types.ts`; SEC-06 PR `#95` aligns `CAPABILITY.exportReports` with `hse.reports.read` emitted by Backend `#71`.
