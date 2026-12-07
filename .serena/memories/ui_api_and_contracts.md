# Frontend API Integration & Typed Contracts (`sentriq_ui_prod`)

- **Supabase Direct Calls (`lib/portal/api.ts`)**: `select(view, query, token)` and `rpc(fn, args, token)` query the Supabase `api` schema directly (`Accept-Profile: api` / `Content-Profile: api`, 20s `PORTAL_TIMEOUT_MS` abort timer, offline/timeout differentiation).
- **NestJS Backend Calls (`lib/portal/api.ts`, `lib/server/client.ts`)**:
  - Authorization & capabilities: `getCapabilities`, `authorize(accessToken, tenantId, permissionKey, action, siteId?)`.
  - Forms & Inspections: `listForms`, `getForm`, `createForm`, `updateForm`, `publishForm`, `listInspections`, `getInspection`, `syncInspections`, `reviewInspection`, `resubmitInspection`, `reassignInspection`.
  - Findings & Actions (PR #31 `feat/findings-and-actions-ui`, depends on Backend PR #22 & DB PR #45): `getFindings`, `createAction`, `getActions`, `updateAction`, `getActionUpdates`, `addActionComment`.
  - Sites directory (PR #29 `feat/site-names`, depends on Backend PR #21): queries `GET /v1/sites?tenantId=` so member/inspector screens render human-readable site names instead of raw UUIDs.
- **Retry & Timeout Discipline (`lib/server/client.ts`)**: `503 busy_retry` honors capped `Retry-After` (<= 60s) with single retry; `429 retry_later` & `409` conflicts never auto-retry; write timeouts/network failures expose `outcomeUnknown: true`, `retrySafe: false` (except batched sync with `clientOpId`).
- **Contract Alignment (`lib/server/contract-types.ts`)**: `SyncFinding.photoRefs` and `InspectionFinding.photoRefs` are typed as `Uuid[]` (matching Backend PR #15 `F-BE-04` and DB `api.v_evidence`), not free-form strings.
