# CONTRACT.md — API surface the new journey requires

Status: authoritative for `sentriq_backend`. Derived from what the prototype's screens actually read and write (`src/state/StoreContext.tsx`, `src/data/selectors.ts`, `src/pages/**`), not from the current backend. Existing endpoints are named where they already cover the need; everything else is new work.

## 0. Conventions

| Topic | Rule |
|---|---|
| Base path | `/v1` (matches the current backend's `v1/*` controllers) |
| Auth | `Authorization: Bearer <supabase access token>`; the backend verifies it against Supabase Auth and never trusts a client-supplied identity |
| Tenant scope | `X-Tenant-Id: <company uuid>` header on every company-scoped call; the backend validates membership and entitlement before any read or write. Path-based tenant ids are not used (DECISION-2) |
| Content type | `application/json` except evidence upload/download |
| Error envelope | `{ "error": { "code": "<machine_code>", "message": "<human_en>", "messageAr": "<human_ar>", "details": { ... }, "requestId": "<uuid>" } }` with the HTTP status in the table below |
| Success envelope | The resource object or `{ "items": [...], "nextCursor": "<opaque>|null" }` for lists. No wrapper around single resources |
| Pagination | Keyset: `?limit=1..100&cursor=<opaque>`; response carries `nextCursor`. Offset paging is not exposed (the prototype paginates client-side; the server must not) |
| Sorting | `?sort=<field>&dir=asc|desc` with a per-endpoint allowlist |
| Filtering | Explicit query params per endpoint, never a generic filter DSL |
| Idempotency | `Idempotency-Key` required on `POST` that creates a record with an externally visible code (inspections, findings via submit, corrective actions, invitations, companies) |
| Concurrency | Mutating endpoints that change lifecycle state require `If-Match: <revision>` or a `revision` field in the body; mismatch returns `409 stale_revision` |
| Dates | `YYYY-MM-DD` for dates, RFC3339 with offset for timestamps. The server returns `asOfDate` on every dashboard/aggregate response; clients must not use the device clock for relative labels |
| Language | `Accept-Language: en|ar` selects the `messageAr`/`message` error variant and the server-rendered labels; record data returns both `*En` and `*Ar` fields |
| Permissions | Every endpoint declares one capability key. The backend calls `api.authorize` / `api.can_use_feature` and fails closed on any unresolved capability |
| Audit | Every mutation writes `audit.events` with actor, tenant, record type, record id, before/after status |

### 0.1 Capability keys used by this contract

Existing keys in the database (`iam.permission_catalog`) are reused where they exist. Keys marked NEW must be added to the catalog.

| Key | Meaning | Status |
|---|---|---|
| `view_hse_overview` | read HSE overview and metrics | exists (prototype key, must map to an existing catalog row) |
| `publish_forms` | publish or archive a company form revision | exists |
| `manage_inspections` | start, run and submit inspections | exists |
| `verify_action_closure` | approve or return a closure request | exists |
| `verify_critical_closure` | same, for critical/high priority | exists (task-scope deny target) |
| `manage_user_lifecycle` | activate/suspend company users | exists |
| `manage_structure` | sites, org units, engagements | exists |
| `manage_company_access` | edit access rules and issue company invitations | NEW |
| `manage_platform_operators` | add/deactivate platform subowners | NEW (owner-only) |
| `manage_platform_tenants` | provision companies, change status, entitlements, exceptions | NEW |
| `manage_platform_invitations` | issue/revoke platform invitations | NEW |
| `view_company_entitlements` | read module availability | NEW |
| `export_reports` | CSV export | NEW |
| `manage_forms` | create/clone/save form drafts | NEW |

## 1. Store action → endpoint map

Every prototype mutation, and the endpoint that must replace it. This table is the implementer's checklist; a screen is not done until every row it uses exists server-side.

| Prototype action | Endpoint |
|---|---|
| `switchPersona` | `GET /v1/me` (identity + role + default route); no impersonation endpoint in production |
| `switchCompany` | `GET /v1/me/tenants`, then `X-Tenant-Id` on subsequent calls |
| `resetDemoData` | none (prototype only) |
| `saveSite` | `POST /v1/sites`, `PATCH /v1/sites/{id}` |
| `saveOrgUnit` | `POST /v1/org-units`, `PATCH /v1/org-units/{id}` |
| `setOrgUnitSites` | `PUT /v1/org-units/{id}/sites` |
| `addPerson` | `POST /v1/people` |
| `togglePersonStatus` | `PATCH /v1/people/{id}/status` |
| `saveEngagement` | `POST /v1/engagements`, `PATCH /v1/engagements/{id}` |
| `addSupervisorNote` | `POST /v1/engagements/{id}/notes` |
| `updateAccessRule` | `PATCH /v1/access-rules/{id}` |
| `issueCompanyInvitation` | `POST /v1/company-invitations` |
| `resendCompanyInvitation` | `POST /v1/company-invitations/{id}/resend` |
| `copyPublicTemplateToCompany` | `POST /v1/forms/from-template` |
| `createBlankCompanyForm` | `POST /v1/forms` |
| `saveCompanyForm` | `PUT /v1/forms/{id}` |
| `publishCompanyForm` | `POST /v1/forms/{id}/publish` |
| `cloneCompanyFormRevision` | `POST /v1/forms/{id}/clone` |
| `startInspection` | `POST /v1/inspections` |
| `saveInspectionDraft` | `PUT /v1/inspections/{id}/responses` |
| `submitInspection` | `POST /v1/inspections/{id}/submit` |
| `createCorrectiveActionFromFinding` | `POST /v1/actions` |
| `advanceActionProgress` | `POST /v1/actions/{id}/transitions` |
| `returnActionToAssignee` | `POST /v1/actions/{id}/transitions` with `to: "in_progress"` and `reason` |
| `provisionDemoCompany` | `POST /v1/platform/companies` |
| `toggleCompanyStatus` | `PATCH /v1/platform/companies/{id}/status` |
| `updateModuleEntitlement` | `PATCH /v1/platform/companies/{id}/entitlements/{entitlementId}` |
| `addSuperadminException` | `POST /v1/platform/companies/{id}/exceptions` |
| `addPlatformSubowner` | `POST /v1/platform/operators` |
| `togglePlatformOperatorStatus` | `PATCH /v1/platform/operators/{id}/status` |
| `issuePlatformInvitation` | `POST /v1/platform/invitations` |
| `updatePlatformInvitationStatus` | `PATCH /v1/platform/invitations/{id}` |
| (dashboard reads) | `GET /v1/dashboard/company-home`, `GET /v1/dashboard/hse-overview` |
| (CSV export) | `GET /v1/reports/{dataset}.csv` |

## 2. Identity, capabilities, tenancy

| Method | Path | Purpose | Request | Response | Errors | Capability |
|---|---|---|---|---|---|---|
| GET | `/v1/me` | acting identity | — | `{personId, name, nameAr, email, membershipRole, companyId, platformRole, defaultRoute, locale}` | 401 | authenticated |
| GET | `/v1/me/tenants` | companies the caller may enter | — | `{items:[{id, code, name, nameAr, status, role}]}` | 401 | authenticated |
| GET | `/v1/me/capabilities` | effective capability envelope | `?companyId` | `{items:[{capabilityKey, effective: allowed\|denied\|expired, reasonKey, scopeType, scopeDetail, explicitDenyReason?}], delegatedSiteIds:[uuid]}` | 401, 403 | authenticated (returns denials rather than 403) |
| POST | `/v1/authorize` | point check for one capability | `{capabilityKey, companyId, scopeType?, scopeId?}` | `{allowed, reasonKey}` | 400, 401 | authenticated |

`reasonKey` vocabulary is fixed and drives the UI text: `explicit_deny`, `task_deny_overrides_broader_allow`, `explicit_allow`, `inherited_allow`, `inherited_deny`, `expired`.

## 3. Platform Administration

All platform endpoints require a platform operator (`iam.platform_operators`, `active = true`, `mfaStatus = verified_aal2`). Subowner restrictions are enforced server-side, not by hiding controls.

### 3.1 Companies

| Method | Path | Request | Response | Errors | Capability |
|---|---|---|---|---|---|
| GET | `/v1/platform/companies` | `?status&q&limit&cursor` | `{items:[{id, code, name, nameAr, legalName, registrationNumber, industry, industryAr, region, regionAr, timezone, activeSince, status, primarySuperadminEmail, profileComplete, activeModuleCount}], nextCursor}` | 403 | `manage_platform_tenants` (read: any operator) |
| GET | `/v1/platform/companies/{id}` | — | company object + `{entitlements:[], exceptions:[]}` | 403, 404 | read |
| POST | `/v1/platform/companies` | `{name, nameAr, code, industry, region, superadminName, superadminEmail}` | `{id, code, entitlementId, invitationId}` | 400 `validation_failed`, 409 `code_taken`, 403 | `manage_platform_tenants` |
| PATCH | `/v1/platform/companies/{id}` | `{name?, nameAr?, industry?, region?, profileComplete?}` | company | 400, 403, 404 | `manage_platform_tenants` |
| PATCH | `/v1/platform/companies/{id}/status` | `{status: "active"\|"suspended", reason}` | company | 400 `reason_required`, 403, 404 | `manage_platform_tenants` |
| GET | `/v1/platform/companies/{id}/entitlements` | — | `{items:[{id, moduleKey, name, nameAr, state, durationDays, grantedDate, expiresDate}]}` | 403, 404 | read |
| PATCH | `/v1/platform/companies/{id}/entitlements/{entitlementId}` | `{state?, durationDays?, expiresDate?}` | entitlement | 400 `invalid_duration`, 403, 404 | `manage_platform_tenants` |
| GET | `/v1/platform/companies/{id}/exceptions` | — | `{items:[{id, targetPersonId, targetPersonName, capabilityName, capabilityNameAr, rationale, expiresDate, configuredBy, active}]}` | 403, 404 | read |
| POST | `/v1/platform/companies/{id}/exceptions` | `{targetPersonId, capabilityName, rationale, expiresDate}` | exception | 400 `rationale_required`, 400 `expiry_in_past`, 403 | `manage_platform_tenants` |

Provisioning rules (must match S26): create the tenant, one `hse_core` entitlement `enabled` for 365 days, and one `pending` platform invitation for the named superadmin expiring in 14 days, in one transaction.

### 3.2 Operators and platform invitations

| Method | Path | Request | Response | Errors | Capability |
|---|---|---|---|---|---|
| GET | `/v1/platform/operators` | — | `{items:[{id, name, nameAr, email, role, mfaStatus, status, addedAt, lastActionEn, lastActionAr}]}` | 403 | any operator |
| POST | `/v1/platform/operators` | `{name, email}` | operator | 403 `owner_only`, 409 `email_exists` | `manage_platform_operators` (owner only) |
| PATCH | `/v1/platform/operators/{id}/status` | `{status: "active"\|"deactivated"}` | operator | 403 `owner_only`, 409 `cannot_deactivate_owner`, 404 | `manage_platform_operators` |
| GET | `/v1/platform/invitations` | `?status` | `{items:[{id, recipientName, email, companyId, companyName, roleScope, issuedAt, expiresAt, status}]}` | 403 | any operator |
| POST | `/v1/platform/invitations` | `{recipientName, email, companyId, roleScope}` | invitation | 400, 403, 404 `company_not_found` | `manage_platform_invitations` |
| PATCH | `/v1/platform/invitations/{id}` | `{status: "pending"\|"revoked"}` | invitation | 409 `invalid_transition`, 403 | `manage_platform_invitations` |

`owner_only` (403 with `code: "owner_only"`) is the required answer when a subowner attempts an operator mutation. It must never be a silent success.

## 4. Company Workspace

All routes below are tenant-scoped by `X-Tenant-Id` and require membership in that tenant.

### 4.1 Sites and organizational units

| Method | Path | Request | Response | Errors | Capability |
|---|---|---|---|---|---|
| GET | `/v1/sites` | `?q&status&limit&cursor` | `{items:[site], nextCursor}` | 403 | membership |
| GET | `/v1/sites/{id}` | — | site + `{orgUnitIds:[]}` | 404 | membership |
| POST | `/v1/sites` | `{name, nameAr, code, location, locationAr, siteLeadName, status}` | site | 400 `validation_failed`, 409 `code_taken` | `manage_structure` |
| PATCH | `/v1/sites/{id}` | same, all optional | site | 400, 404 | `manage_structure` |
| GET | `/v1/org-units` | `?q&limit&cursor` | `{items:[orgUnit + siteIds[]], nextCursor}` | 403 | membership |
| POST | `/v1/org-units` | `{code, name, nameAr, description, descriptionAr, linkedSiteIds[]}` | orgUnit | 400, 409 `code_taken` | `manage_structure` |
| PATCH | `/v1/org-units/{id}` | same, all optional | orgUnit | 400, 404 | `manage_structure` |
| PUT | `/v1/org-units/{id}/sites` | `{siteIds: []}` | `{siteIds: []}` | 400 `site_not_in_tenant`, 404 | `manage_structure` |

Site fields: `id, companyId, code, name, nameAr, location, locationAr, siteLeadName, status(active|commissioning)`. Org unit fields: `id, companyId, code, name, nameAr, description, descriptionAr`. Links are stored as rows in a join table, unique per `(site_id, org_unit_id)`.

### 4.2 People, engagements, supervisor notes

| Method | Path | Request | Response | Errors | Capability |
|---|---|---|---|---|---|
| GET | `/v1/people` | `?q&status&siteId&role&limit&cursor` | `{items:[person + {engagementCount, primarySiteName}], nextCursor}` | 403 | membership |
| GET | `/v1/people/{id}` | — | person + `{engagements:[]}` | 404 | membership |
| POST | `/v1/people` | `{badgeCode?, name, nameAr, email, jobTitle, jobTitleAr, membershipRole, primarySiteId}` | person | 400, 409 `email_exists`, 400 `site_not_in_tenant` | membership |
| PATCH | `/v1/people/{id}/status` | `{status: "active"\|"suspended"}` | person | 403 `capability_denied`, 404 | `manage_user_lifecycle` |
| GET | `/v1/engagements` | `?personId&siteId&orgUnitId&type&status&remediation=missing_contractor\|missing_supervisor&limit&cursor` | `{items:[engagement + {personName, personNameAr, siteName, orgUnitName, supervisorName}], nextCursor}` | 403 | membership |
| POST | `/v1/engagements` | `{personId, type, isPrimary, siteId, orgUnitId, contractorCompany, requiresInternalSupervisor, internalSupervisorId, startDate, endDate}` | engagement | 400 `contractor_company_required`, 400 `site_required`, 400 `org_unit_required`, 400 `org_unit_site_mismatch`, 409 `multiple_primary_engagements` | `manage_structure` |
| PATCH | `/v1/engagements/{id}` | same, all optional | engagement | same as POST, 409 `stale_revision` | `manage_structure` |
| POST | `/v1/engagements/{id}/notes` | `{text}` | supervisorNote | 400 `empty_note`, 403 `notes_only_scope_required`, 404 | supervisor scope `assigned_read` + `notes_only` |
| GET | `/v1/engagements/{id}/notes` | — | `{items:[{id, authorName, createdAt, text}]}` | 403, 404 | supervisor scope or `manage_structure` |

Engagement invariants, enforced in the database, not only here: `contractorCompany` non-empty if and only if `type = contractor_worker`; at most one `active` engagement with `isPrimary = true` per person; `orgUnitId` must belong to a site linked to `siteId`; ending an engagement revokes supervisor delegations tied to it.

### 4.3 Access rules, invitations, entitlements (company view)

| Method | Path | Request | Response | Errors | Capability |
|---|---|---|---|---|---|
| GET | `/v1/access-rules` | `?personId` | `{items:[{id, personId, capabilityKey, capabilityLabel, capabilityLabelAr, scopeType, scopeDetail, scopeDetailAr, rule, explicitDenyReason?, explicitDenyReasonAr?}]}` | 403 | membership |
| PATCH | `/v1/access-rules/{id}` | `{rule: "inherited"\|"allowed"\|"denied", explicitDenyReason?}` | accessRule | 400 `deny_reason_required`, 409 `scope_not_grantable`, 404 | `manage_company_access` |
| GET | `/v1/company-invitations` | `?status` | `{items:[{id, recipientName, email, roleLabel, siteScope, issuedDate, expiresDate, status}]}` | 403 | membership |
| POST | `/v1/company-invitations` | `{recipientName, email, roleLabel, siteScope}` | invitation | 400, 409 `invitation_pending`, 403 | `manage_company_access` |
| POST | `/v1/company-invitations/{id}/resend` | — | invitation (refreshed) | 409 `not_resendable`, 404 | `manage_company_access` |
| GET | `/v1/company/entitlements` | — | `{items:[moduleEntitlement]}` | 403 | `view_company_entitlements` |
| GET | `/v1/company/exceptions` | — | `{items:[superadminException]}` | 403 | `view_company_entitlements` |

## 5. HSE Workspace

### 5.1 Public library and company forms

| Method | Path | Request | Response | Errors | Capability |
|---|---|---|---|---|---|
| GET | `/v1/library/templates` | `?category` | `{items:[{id, code, category, titleEn, titleAr, summaryEn, summaryAr, typicalUsersEn, typicalUsersAr, version, updatedAt, sectionCount, questionCount}]}` | 403 | membership |
| GET | `/v1/library/templates/{id}` | — | template with `sections[].questions[]` | 404 | membership |
| POST | `/v1/forms/from-template` | `{templateId, titleEn?, titleAr?}` | companyForm | 404 `template_not_found`, 409 `copy_conflict` | `manage_forms` |
| GET | `/v1/forms` | `?status&q&limit&cursor` | `{items:[formSummary], nextCursor}` — **exists** | 403 | membership |
| POST | `/v1/forms` | `{code, titleEn, titleAr}` — **exists** | `{id}` | 400, 409 `code_taken` | `manage_forms` |
| GET | `/v1/forms/{id}` | — **exists** | form with `sections[].questions[]`, `revision`, `status` | 404 | membership |
| PUT | `/v1/forms/{id}` | `{titleEn, titleAr, summaryEn, summaryAr, sections[]}` — **exists** | form | 400 `validation_failed`, 409 `published_immutable`, 409 `stale_revision` | `manage_forms` |
| POST | `/v1/forms/validate` | `{sections[]}` — **exists** | `{valid, errors:[{path, code, messageEn, messageAr}]}` | 400 | `manage_forms` |
| POST | `/v1/forms/{id}/publish` | `{revision}` | `{version, publishedAt}` | 400 `validation_failed`, 403 `capability_denied`, 409 `already_published` | `publish_forms` |
| POST | `/v1/forms/{id}/clone` | `{fromRevision}` — **exists** | `{id, revision}` | 404 | `manage_forms` |
| GET | `/v1/forms/{id}/versions` | — **exists** | `{items:[{version, publishedAt, publishedBy}]}` | 404 | membership |
| GET | `/v1/forms/{id}/versions/{version}` | — **exists** | version snapshot | 404 | membership |
| GET | `/v1/forms/{id}/compare` | `?from&to` — **exists** | diff | 400, 404 | membership |

Form payload (both languages required for titles, prompts and options):

```
form      { id, companyId, code, sourceTemplateId|null, titleEn, titleAr, summaryEn, summaryAr,
            revision, status: draft|published|archived, ownerName, updatedAt, sections[] }
section   { id, code, titleEn, titleAr, descriptionEn?, descriptionAr?, isRepeatingGroup, questions[] }
question  { id, code, promptEn, promptAr, helpEn?, helpAr?, fieldType, required, options?, optionsAr?,
            autoFlagOnUnsafe, unsafeTriggerValue?, defaultFindingSeverity, evidenceRequiredOnFlag,
            conditionalRule?: { dependsOnQuestionCode, operator: equals|not_equals, value, effect: show|require|require_evidence },
            scoringWeight?, formulaExpression? }
```

`fieldType` is one of `yes_no, single_choice, multi_choice, text, number, date, photo, repeating_group`. Validation that must run server-side on save and on publish: unique question codes within the form; choice types need ≥1 option with both languages; `autoFlagOnUnsafe` requires `defaultFindingSeverity`; a `conditionalRule` must reference an existing question code that precedes it; `formulaExpression` must parse against the numeric/score questions of the same form.

### 5.2 Inspections

| Method | Path | Request | Response | Errors | Capability |
|---|---|---|---|---|---|
| GET | `/v1/inspections` | `?status&siteId&formId&inspectorId&cohort=true&q&limit&cursor` | `{items:[inspectionSummary], nextCursor}` | 403 | membership |
| GET | `/v1/inspections/{id}` | — | inspection with `responses[]`, `derivedFindingIds[]`, `reviewNote` | 404 | membership |
| POST | `/v1/inspections` | `{formId, siteId, facilityArea, inspectorId, titleEn?}` | `{id, code, status, responses[]}` | 400 `form_not_published`, 400 `site_not_in_tenant`, 403 `site_outside_delegation`, 404 | `manage_inspections` |
| PUT | `/v1/inspections/{id}/responses` | `{responses:[response], revision}` | `{savedAt, answeredCount, totalCount}` | 409 `inspection_not_in_progress`, 409 `stale_revision`, 400 `unknown_question` | `manage_inspections` |
| POST | `/v1/inspections/{id}/submit` | `{responses:[response], revision}` | `{status:"completed", derivedFindingIds:[], codes:[]}` | 400 `required_answers_missing` (if the tenant enables strict submit), 409 `already_submitted`, 409 `stale_revision` | `manage_inspections` |
| GET | `/v1/inspections/{id}/findings` | — | `{items:[findingSummary]}` | 404 | membership |

```
response  { questionId, questionCode, sectionTitleEn, sectionTitleAr, promptEn, promptAr,
            value, flagged, flagNote, suggestedSeverity, evidence:[evidenceRef] }
```

Server rules: the inspection snapshots form code, title, revision, section and question text at creation, so a later form revision never rewrites history; `code` is generated server-side as `INS-<year>-<sequence>` under a lock; `inCurrentCohort` is assigned by the server from the schedule, never by the client; submit is transactional and derives findings in the same transaction (§7.3 of SPEC).

### 5.3 Findings

| Method | Path | Request | Response | Errors | Capability |
|---|---|---|---|---|---|
| GET | `/v1/findings` | `?status&severity&siteId&inspectionId&q&limit&cursor` — **exists, widen filters** | `{items:[findingSummary], nextCursor}` | 403 | membership |
| GET | `/v1/findings/{id}` | — | finding with source traceability, evidence, timeline, linkedActionIds | 404 | membership |
| PATCH | `/v1/findings/{id}` | `{status: "under_review"\|"closed", note}` | finding | 409 `invalid_transition`, 403 | `manage_inspections` |

Findings are created only by inspection submit (and by seed/import); there is no manual create endpoint. Severity is `critical|high|medium|low`; status is `open|under_review|closed`.

### 5.4 Corrective actions

| Method | Path | Request | Response | Errors | Capability |
|---|---|---|---|---|---|
| GET | `/v1/actions` | `?status&siteId&priority&mine=true&overdue=true&q&limit&cursor` | `{items:[actionSummary], nextCursor}` — **exists, widen filters** | 403 | membership |
| GET | `/v1/actions/{id}` | — | action with source chain, evidence, timeline, `revision` | 404 | membership |
| POST | `/v1/actions` | `{findingId, titleEn, titleAr?, scopeDescriptionEn, priority, assigneeId, reviewerId, dueDate}` | `{id, code}` | 400 `assignee_equals_reviewer`, 400 `due_date_in_past`, 404 `finding_not_found`, 409 `duplicate_action` | `manage_inspections` (prototype: `canCreateCorrectiveAction`) |
| POST | `/v1/actions/{id}/transitions` | `{to: "in_progress"\|"closure_requested"\|"closed", note?, reason?, attachEvidence?, revision}` | action | 400 `reason_required`, 403 `self_closure_forbidden`, 403 `capability_denied`, 409 `invalid_transition`, 409 `stale_revision` | transition-specific (see below) |
| POST | `/v1/actions/{id}/comments` | `{body, evidenceId?}` — **exists** | comment | 400 `empty_body` | membership with action visibility |
| GET | `/v1/actions/{id}/updates` | — **exists** | `{items:[update]}` | 404 | membership |

Transition capability rules, enforced in one place:

| From → To | Who |
|---|---|
| `open` → `in_progress` | the assignee, or a persona holding `manage_inspections` |
| `in_progress` → `closure_requested` | the assignee, or a persona holding `manage_inspections` |
| `closure_requested` → `closed` | `verify_action_closure`, and never the assignee; `verify_critical_closure` additionally required when priority is `critical` or `high` |
| `closure_requested` → `in_progress` | same as close, plus a non-empty `reason` (minimum 5 characters per the v1 prototype; the v2 prototype only requires non-empty — DECISION-3) |

Every transition increments `revision` and appends an `audit.events` row plus a timeline entry.

### 5.5 Evidence

The existing evidence endpoints are kept as-is; the new screens need only the intent/confirm/download cycle plus a link to a record:

| Method | Path | Request | Response | Errors |
|---|---|---|---|---|
| POST | `/v1/evidence/intents` | `{recordType, recordId, fileName, mimeType, sizeBytes}` — **exists** | `{id, uploadUrl, expiresAt}` | 400 `unsupported_type`, 413 `too_large` |
| POST | `/v1/evidence/{id}/confirm` | `{checksum}` — **exists** | `{id, state:"attached"}` | 409 |
| POST | `/v1/evidence/{id}/discard` | — **exists** | 204 | 404 |
| GET | `/v1/evidence/{id}` | — **exists** | status | 404 |
| GET | `/v1/evidence/{id}/download` | — **exists** | signed URL | 403, 404 |

`recordType` must accept `inspection_response`, `finding`, `action` so the runner, the finding case file and the action case file can all attach evidence.

## 6. Aggregates and exports

Dashboards must be computed server-side from the same rows the registers read; the client must never recompute a KPI from a page of results.

| Method | Path | Request | Response |
|---|---|---|---|
| GET | `/v1/dashboard/company-home` | — | `{asOfDate, readiness:{steps:[{number, key, titleEn, titleAr, detailEn, detailAr, status, ctaEn, ctaAr, route}], completedCount, totalCount, percentage}, siteRollups:[{siteId, code, name, orgUnitLinkCount, peopleCount, supervisorCoveragePct, openFindingsCount, cohortInspectionsTotal, cohortInspectionsCompleted, inspectionCompletionPct}], entitlements:[], activity:[{id, timestamp, actorName, actorInitials, category, summaryEn, summaryAr, targetRoute, recordCode}]}` |
| GET | `/v1/dashboard/hse-overview` | `?siteId` | `{asOfDate, inspections:{total, completed, inProgress, queued, cohortCompleted, cohortTotal, cohortCompletionPct, overallCompletionPct, targetPct, deltaFromTarget}, findings:{total, open, underReview, closed, criticalOpen}, actions:{total, open, inProgress, closureRequested, closed, active, overdue, oldestOverdueDays, closedPct}, pipeline:{stages:[{key, count}]}, interventionQueue:[{type, code, title, siteId, priority, dueLabel, route}], charts:{raisedVsClosed:[{weekStart, raised, closed}], completionBySite:[{siteId, name, pct, belowTarget}]}}` |
| GET | `/v1/reports/{dataset}.csv` | dataset ∈ `inspections\|findings\|actions`, `?siteId` | `text/csv; charset=utf-8` with UTF-8 BOM, `Content-Disposition: attachment; filename="sentriq-<code>-<dataset>-<asOfDate>.csv"` | 
| GET | `/v1/reports/definitions` | — | `{items:[{metricKey, labelEn, labelAr, numerator, denominator, rounding, source}]}` so the UI can print the denominators it must show |

CSV column order is fixed by SPEC S22 and must not drift. Every export is tenant-scoped by construction: the query is filtered by `X-Tenant-Id` before any row is serialised.

## 7. Error catalogue

| HTTP | code | Meaning | UI treatment |
|---|---|---|---|
| 400 | `validation_failed` | field errors in `details.fields` | inline per-field messages |
| 400 | `reason_required` | return/deny/suspend without a reason | inline under the reason field |
| 400 | `assignee_equals_reviewer` | separation of duties violated | inline on the reviewer field |
| 400 | `contractor_company_required` | contractor engagement without a company | inline on the contractor field |
| 400 | `multiple_primary_engagements` | second primary engagement | inline on the primary toggle |
| 400 | `required_answers_missing` | submit with unanswered required questions | jump to the first missing question |
| 401 | `unauthenticated` | missing/expired token | redirect to sign-in |
| 403 | `capability_denied` | capability missing | disable the control and print the reason |
| 403 | `owner_only` | subowner attempted an owner action | hide the control, print the boundary |
| 403 | `self_closure_forbidden` | assignee attempted to close | print the independent-review notice |
| 403 | `site_outside_delegation` | delegated admin touched a site outside the envelope | inline notice |
| 404 | `not_found` | record absent, or absent in this tenant | "not found in active tenant" state |
| 409 | `stale_revision` | concurrent change | reload the record and re-apply |
| 409 | `invalid_transition` | lifecycle jump not allowed | keep the current state, explain |
| 409 | `code_taken` / `email_exists` / `invitation_pending` | uniqueness | inline |
| 413 | `too_large` | evidence over the bucket limit | inline |
| 422 | `entitlement_inactive` | module not enabled for the tenant | roadmap/disabled state |

## 8. Diff against the current backend (`sentriq_backend` main)

Existing controllers: `v1/actions` (GET, GET/:id, GET/:id/updates, POST, PATCH/:id, POST/:id/comments), `v1/me/capabilities`, `v1/authorize`, `v1/evidence` (intents, :id/confirm, :id/discard, :id, :id/download), `v1/findings` (GET), `v1/forms` (list, validate, create, get, put, submit, return, approve, status, clone, versions, version, compare).

| Area | Today | Needed |
|---|---|---|
| Identity | `/v1/me/capabilities`, `/v1/authorize` | add `/v1/me`, `/v1/me/tenants` |
| Platform | none | whole `/v1/platform/*` surface (§3) |
| Sites / org units | none in the backend (UI reads PostgREST views directly) | `/v1/sites`, `/v1/org-units` CRUD + link set |
| People / engagements | none in the backend | `/v1/people`, `/v1/engagements`, `/v1/engagements/{id}/notes` |
| Access rules / company invitations | none in the backend (RPCs exist) | `/v1/access-rules`, `/v1/company-invitations` |
| Company entitlements | none | `/v1/company/entitlements`, `/v1/company/exceptions` |
| Forms | create/get/put/clone/versions/compare exist | add `/v1/forms/from-template`, `/v1/forms/{id}/publish`; add `published_immutable` and `stale_revision` handling |
| Library templates | none | `/v1/library/templates` |
| Inspections | none (no controller) | full `/v1/inspections` surface (§5.2) |
| Findings | list only | add GET by id, PATCH status, richer filters |
| Actions | CRUD + comments | add `/transitions` with revision guard and the four transition rules; widen filters |
| Dashboards | none | `/v1/dashboard/company-home`, `/v1/dashboard/hse-overview` |
| Reports | none | `/v1/reports/{dataset}.csv`, `/v1/reports/definitions` |

## 9. Decisions taken where the prototype is silent

- **DECISION-1** — `asOfDate` is server-provided per response; the client never derives relative labels from the device clock. In production it is the server's current date.
- **DECISION-2** — tenant is carried in `X-Tenant-Id`, not the path, so no endpoint can be called without an explicit tenant.
- **DECISION-3** — return reason minimum length is 5 characters (the v1 prototype's rule, already enforced in the database as `hse_form_reason_rules`), even though the v2 prototype only checks non-empty.
- **DECISION-4** — a derived finding's owner is the site lead of the inspection site; when the site has no lead, the acting inspector. The prototype hardcodes `per-nsm-006`; that is a seed artefact, not a rule.
- **DECISION-5** — closing the last linked corrective action does not auto-close the finding; finding closure is an explicit review step.
- **DECISION-6** — "archive" exists in the copy but has no control in the prototype. Publish and clone are implemented; archive is exposed as `POST /v1/forms/{id}/status` with `archived` behind `publish_forms`, with no UI control until the owner asks for one.
- **DECISION-7** — the database's form chain is draft → submit_for_approval → approve → published. The prototype's single "Publish revision" maps to that chain executed atomically inside `/v1/forms/{id}/publish`, so the stored version history stays intact.
- **DECISION-8** — strict submit (block submit while required answers are empty) is enforced client-side in the prototype only; the server accepts a submit with missing required answers and returns them in `details.missingQuestionIds`, because a field worker may legitimately submit a partial record. If the owner wants hard blocking, flip it in one place.
- **DECISION-9** — offline capture is out of scope for this journey; the runner requires connectivity and saves drafts server-side.
