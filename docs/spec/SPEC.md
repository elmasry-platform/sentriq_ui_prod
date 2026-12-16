# SPEC.md — SENTRIQ New Journey, authoritative product specification

Status: authoritative. Three implementation tasks (frontend `sentriq_ui_prod`, backend `sentriq_backend`, database `sentriq`) build against this document. Where this document and a memory of an older prototype disagree, this document wins.

## 0. Source of truth and how this was derived

| Item | Value |
|---|---|
| Product source | Google Drive folder `sentriq-enterprise-prototype`, shared by the owner (folder id `1zfEtQJ4vd7FSlQ0FfI17CQIyT6m-0fBc`) |
| Files read | 74 files, 2.9 MB: `src/**` (44), `docs/**` (3), `screenshots/**` (27), `scripts/**` (2), root config |
| Prototype stack | Vite + React + TypeScript SPA, `react-router-dom`, no backend, state in `localStorage['sentriq_enterprise_prototype_v2']` |
| Canonical demo date | `asOfDate = 2026-12-15` (`src/data/seed.ts`, `AS_OF_DATE`) |
| Reference tenants | `comp-nsm` Northstar Mining `NSM-01`; `comp-ajl` Al-Jazira Industrial Logistics `AJL-02` |
| Copy | 792 unique bilingual strings, extracted mechanically into `COPY.md` |
| Superseded | `prototype/` at commit `2c295cd` in `elmasry-platform/sentriq_backend_gemini_sandbox` (Next.js, 7 personas, `app/preview/**`). Not the target. Do not implement from it. |

Everything below was read from the prototype source, not inferred from screenshots. Where the prototype does not decide something, the decision is written as **DECISION-n** and is repeated in `GAPS.md`.

## 1. Product shape in one paragraph

SENTRIQ is a multi-tenant QHSE platform with three separated workspaces: **Platform Administration** (SaaS control plane: tenants, module entitlements, platform operators, platform invitations, governance summary), **Company Workspace** (tenant setup: sites, organizational units, workforce, engagements, access delegation, module availability), and **HSE Workspace** (operations: overview, forms library, company forms, form builder, inspections, findings, corrective actions, reports, plus two planned modules). A tenant is called a company; a user's rights inside a company are a company role plus an optional delegation envelope; a corrective action always separates the assignee from an independent closure reviewer.

## 2. Personas

Seven evaluation personas exist in the prototype and are the reference for permissions. In production they are roles, not switches; the persona switcher is a review utility (see §4.9).

| # | Persona id | Name | Email | Company | personId | Default route |
|---|---|---|---|---|---|---|
| 1 | `platform_owner` | Kareem El-Masry | owner@sentriq.demo | none (all tenants) | null | `/platform/overview` |
| 2 | `platform_subowner` | Salma Nabil | subowner@sentriq.demo | none (all tenants) | null | `/platform/overview` |
| 3 | `company_superadmin` | Ahmed Hassan | ahmed.hassan@northstar.demo | `comp-nsm` | `per-nsm-001` | `/company/home` |
| 4 | `company_admin` | Layla Mansour | layla.mansour@northstar.demo | `comp-nsm` | `per-nsm-005` | `/company/home` |
| 5 | `inspector` | Nour Samir | nour.samir@northstar.demo | `comp-nsm` | `per-nsm-004` | `/hse/inspections` |
| 6 | `action_assignee` | Omar Khaled | omar.khaled@northstar.demo | `comp-nsm` | `per-nsm-003` | `/hse/actions` |
| 7 | `closure_reviewer` | Mariam Ali | mariam.ali@northstar.demo | `comp-nsm` | `per-nsm-002` | `/hse/actions` |

Company membership roles (`CompanyMembershipRole`) are a different axis from personas: `company_superadmin`, `company_admin`, `hse_reviewer`, `supervisor`, `inspector`, `worker`. A person record carries one membership role; the persona is what the reviewer is currently acting as.

### 2.1 Capability matrix (source: `src/data/selectors.ts`, `evaluatePersonaPermissions`, `canPersonaReviewActionClosure`)

Legend: Y = allowed, N = denied, D = denied by an explicit task-level deny that must fail closed.

| Capability | owner | subowner | company_superadmin | company_admin | inspector | action_assignee | closure_reviewer |
|---|---|---|---|---|---|---|---|
| Access Platform workspace | Y | Y | N | N | N | N | N |
| Add / deactivate Platform Subowners | Y | N | N | N | N | N | N |
| Access Company workspace | Y | Y | Y | Y | N | N | N |
| Manage structure (sites, org units) | Y | N | Y | N | N | N | N |
| Activate / suspend company users | Y | N | Y | N | N | N | N |
| Manage company access rules | Y | N | Y | N | N | N | N |
| Issue / resend company invitations | Y | N | Y | N | N | N | N |
| Publish company forms | Y | N | Y | N | N | N | Y |
| Start inspection | Y | N | Y | Y | Y | N | Y |
| Create corrective action from finding | Y | N | Y | Y | N | N | Y |
| Advance assigned action (open → in progress) | N | N | Y | Y | N | Y (own only) | N |
| Request closure | N | N | Y | Y | N | Y (own only) | N |
| Verify closure / return closure request | Y | N | Y | D (critical, high only) | N | N | Y |
| Delegated site envelope | none | none | none | `site-nsm-pn`, `site-nsm-c2` | none | none | none |

Two rules are structural and must be enforced server-side, not only hidden in the UI:

1. **Independent review**: the assignee of a corrective action can never approve or close it. `canPersonaReviewActionClosure` returns denied whenever the acting person id equals `action.assigneeId`, and `advanceActionProgress` refuses `nextStatus === 'closed'` in that case at store level too.
2. **Subowner containment**: only the Platform Owner can add or deactivate a Platform Subowner. The store returns without mutating for any other persona.

## 3. Workspaces and navigation

Navigation is derived from the URL prefix: `/platform*` → platform, `/company*` → company, everything else → hse. Route guard (source: `src/components/shell/AppShell.tsx:112-118`): if the active workspace is platform and the persona lacks `canAccessPlatformWorkspace`, redirect; same for company. HSE has no guard: every persona may open `/hse/*`.

| Workspace | Nav group | Item | Route | Badge |
|---|---|---|---|---|
| Platform | SaaS Platform Governance | Platform Overview | `/platform/overview` | — |
| Platform | SaaS Platform Governance | Companies | `/platform/companies` | company count |
| Platform | SaaS Platform Governance | Platform Operators | `/platform/operators` | operator count |
| Platform | SaaS Platform Governance | Platform Invitations | `/platform/invitations` | pending count |
| Platform | SaaS Platform Governance | Platform Access | `/platform/access` | — |
| Company | Company Control | Company Home | `/company/home` | — |
| Company | Operational Structure | Sites | `/company/sites` | site count |
| Company | Operational Structure | Organizational Units | `/company/org-units` | unit count |
| Company | Operational Structure | People | `/company/people` | — |
| Company | Operational Structure | Engagements | `/company/engagements` | — |
| Company | Company Governance | Company Access | `/company/access` | — |
| Company | Company Governance | Module Availability | `/company/entitlements` | — |
| HSE | Operations | HSE Overview | `/hse/overview` | — |
| HSE | Operations | Forms Library | `/hse/library` | — |
| HSE | Operations | Company Forms | `/hse/forms` | — |
| HSE | Operations | Inspections | `/hse/inspections` | — |
| HSE | Operations | Findings | `/hse/findings` | — |
| HSE | Operations | Corrective Actions | `/hse/actions` | — |
| HSE | Operations | Reports | `/hse/reports` | — |
| HSE | Future Phases | Hazards & Risk | `/hse/hazards-risk` | "Planned" |
| HSE | Future Phases | Incident Management | `/hse/incidents` | "Planned" |

The Platform workspace sidebar also carries a static "Tenant Context Boundary" note. The top bar carries: product mark, workspace switcher (segments shown only when the persona may enter that workspace), active tenant selector (company name + code), language toggle, and the user menu. The company and HSE workspaces show an active-tenant sub-header on mobile.

Root behaviour: `/` redirects to `/company/home`; any unmatched path redirects to `/company/home`.

## 4. Global behaviours

### 4.1 Language and direction
`lang` is `en` or `ar`, persisted separately under `sentriq_enterprise_prototype_v2_lang`. Switching sets `<html lang>` and `<html dir>` (`rtl` for Arabic). All layout uses logical properties. Every record code, id, email, timestamp and formula is wrapped in `<Bdi>` (`dir="ltr"`, nowrap, tabular numerals) so codes do not split or reverse inside Arabic text. Directional icons are mirrored under RTL; universal icons are not.

### 4.2 Tenant isolation
Every company-scoped selector filters by `companyId === activeCompanyId` (`selectTenantScope`). Switching tenant resets detail routes to the workspace landing so a stale record id from the previous tenant never renders. Platform-level collections (companies, platform operators, platform invitations) are not tenant-scoped.

### 4.3 Permission evaluation order
Company access rules carry a `rule` of `inherited | allowed | denied` at a scope of `company | site | task`, and a capability key from: `view_hse_overview`, `publish_forms`, `manage_inspections`, `verify_action_closure`, `verify_critical_closure`, `manage_user_lifecycle`, `manage_structure`. Precedence, highest first: task-level deny → any explicit deny → explicit allow → inherited allow → inherited deny. An explicit deny always beats a broader allow, and a task-level deny beats every broader allow. The UI shows the reason (`explicitDenyReason`) inline when it blocks.

### 4.4 Module availability
Module entitlements are per company: `moduleKey` in `hse_core`, `contractor_readiness`, `analytics_export`, `hazards_risk`, `incident_mgmt`; `state` in `enabled | disabled | planned`; `durationDays` (default 365), `grantedDate`, `expiresDate`. `hazards_risk` and `incident_mgmt` are `planned` and their screens render as disabled roadmap pages. Targeted Superadmin Exceptions are separate records that grant one named capability to one named person with a rationale and an expiry.

### 4.5 Dates and relative labels
All relative labels are computed against `asOfDate` (`parseDateDaysDiff`, `formatRelativeDue`, `formatRelativeActivityTime`): `Overdue 9d`, `Due today`, `Due in 4d`, `Closed`, and activity times as `Today, 09:38`, `Yesterday, 17:40`, else `YYYY-MM-DD · HH:mm`. Arabic equivalents: `متأخر 9 يوم`, `يستحق اليوم`, `يستحق خلال 4 يوم`, `مُغلق`, `اليوم، 09:38`, `أمس، 17:40`.

### 4.6 Codes
`INS-2026-NNN` inspections, `FND-NNN` findings, `ACT-NNN` corrective actions, `FRM-NNN` company forms, `LIB-XXX-NN` public templates, `NSM-PN` style site codes, `OU-XXX` org unit codes, `CSI-NNN` legacy company form codes present in the seed. Tenant codes are `NSM-01`, `AJL-02`.

### 4.7 Feedback
Mutations give immediate inline feedback: a save confirmation banner (`triggerSaveFeedback`), inline validation errors under the offending field, and a disabled control with an explanation when the persona lacks the capability. There is no toast system in v2; the v1 toast list is not part of the target.

### 4.8 Empty, loading, error states
Every register has a designed empty state with an explanatory line and, where setup is a prerequisite, a CTA to the setup screen. Known empty states: no operational sites (with a guided "preview empty state" toggle on Sites), no published form or no site for starting an inspection (Start Inspection), no matching records for a filter (all registers), and "record not found in active tenant" for detail routes with a foreign id.

### 4.9 Prototype review utility
Persona switching, tenant switching and data reset live in a review utility that is closed by default and never appears in customer-facing chrome: `Alt+R`, the user menu item "Prototype Review Utility", `/signin`, or `?review=1`. In production this is replaced by real authentication and tenancy; the review utility must not ship.

## 5. Data model the screens read

The prototype state (`CanonicalStoreState`) is the contract for the UI. Field-by-field: see `src/types/domain.ts`, reproduced in `SCHEMA.md` §2 as the target physical model.

Top-level collections: `companies`, `sites`, `orgUnits`, `siteOrgLinks`, `people`, `engagements`, `companyAccessRules`, `companyInvitations`, `moduleEntitlements`, `superadminExceptions`, `publicTemplates`, `companyForms`, `inspections`, `findings`, `actions`, `platformOperators`, `platformInvitations`, `activityFeed`, plus `schemaVersion`, `asOfDate`, `activePersona`, `activeCompanyId`, `reviewModeOpen`.

Derived, never stored: setup readiness (7 steps), site rollups, HSE metrics (inspection/finding/action breakdowns, cohort completion, overdue counts), and every register's filter/sort/pagination result.

## 6. Screens

Each screen below is a build contract: route, who may open it, what it shows, what a user can do, the states it must have, and the copy keys that must be rendered verbatim (keys resolve in `COPY.md`). "Store action" names are the prototype's mutation names; `CONTRACT.md` maps each to an HTTP endpoint.

### S01 `/signin` — Session entry
- **Access**: public (the only unauthenticated route).
- **Purpose**: branded entry plus the evaluation entry point. Production replaces it with real Supabase Auth sign-in; the prototype's persona cards must not ship.
- **Regions**: brand panel with headline "Operational QHSE & Workforce Readiness for Multi-Site Industry"; sign-in card "Sign in to SENTRIQ"; persona grid of 7 cards (name, title, scope summary, email); tenant selector "Tenant Company Context"; "Reset Seed" control; an expandable "Session Expired or Invalid Token (Simulated State)" panel.
- **Data**: `PERSONAS`, `state.companies`, `state.activePersona`, `state.activeCompanyId`.
- **Actions**: `switchPersona` (returns that persona's default route, then navigates), `switchCompany`, `resetDemoData`.
- **States**: normal; expired/invalid session panel expanded.
- **Copy**: `SignInPage.tsx#1-14`.

### S02 `/company/home` — Company Home (Anchor screen 1)
- **Access**: company workspace personas (owner, subowner, superadmin, company admin).
- **Purpose**: corporate control surface, not an HSE dashboard: setup readiness, structure coverage, workspace posture, administration activity.
- **Regions** (asymmetric 8/4 grid): (1) header with company name, code, status, region, and a "Setup readiness" summary `3 of 7 complete · 43%` with progress bar; (2) 7-step readiness checklist, each row number `01`-`07`, title, dynamic detail sentence, status chip (`Complete` / `Action needed` / `In progress`), and a CTA link; (3) "Sites and structure" coverage table with columns Site, Org unit links, People, Supervisor coverage, Open findings, one row per site plus a total row; (4) "Enabled Workspaces" cards with module name, state, duration/expiry; (5) "Recent activity" feed (actor initials, summary, relative time, target route); (6) "Invite member" action opening a modal.
- **Data**: `selectSetupReadiness`, `selectSiteRollups`, `selectTenantScope` (entitlements, activityFeed).
- **Readiness steps** (exact rules, source `selectSetupReadiness`): 01 Company profile — complete when `company.profileComplete`; 02 Sites — complete when ≥1 site; 03 Organizational units — complete when ≥1 unit and ≥1 site-unit link; 04 People and contractor companies — action needed when any `contractor_worker` engagement lacks `contractorCompany` or is flagged `needsContractorRemediation`, CTA deep-links `/company/engagements?filter=missing_contractor`; 05 Internal supervisors — action needed when any engagement has `requiresInternalSupervisor` and no `internalSupervisorId`, CTA `?filter=missing_supervisor`; 06 Forms library — in progress while any company form is `draft` (CTA opens the first draft in the builder) or when no form is published; 07 Invitations and access — in progress while any invitation is `pending` or `expired`, CTA `?tab=invitations`, expired rows offer "Resend expired". Percentage is `Math.round(completed/7*100)`.
- **Actions**: invite member modal (Full Name, Corporate Email, Role Assignment, Primary Site Scope) → `issueCompanyInvitation`; step CTAs navigate.
- **States**: zero sites → coverage table shows an explanatory row and the Sites CTA; readiness steps recompute live after any remediation.
- **Copy**: `CompanyHomePage.tsx#1-42`.

### S03 `/company/sites` — Operational Sites
- **Access**: company workspace. Create/edit allowed to `canManageStructure` (owner, company superadmin); other personas see the register read-only.
- **Purpose**: site register with human-readable names and codes; never raw UUID entry.
- **Regions**: title "Operational Sites" + count; search box ("Filter by site name, code, or area..."); "Preview empty state" toggle; "Add Site" button; table columns Site & Code, Linked Org Units, People, Supervisor Coverage, Open Findings, Status, Actions; row actions Edit and View detail; detail panel/drawer with site attributes and linked units.
- **Create/edit form fields**: Site Name (English)*, Site Code*, Site Name (Arabic), Facility Location / Sector, Site Lead, Operational Status (`active` | `commissioning`).
- **Validation**: name (English) and code required; code is upper-cased and trimmed; Arabic name falls back to the English name; location Arabic falls back to English.
- **Data**: `selectSiteRollups` (people count = people whose `primarySiteId` is the site; supervisor coverage = supervised active engagements ÷ active engagements, 100% when none; open findings = findings with status `open`).
- **Actions**: `saveSite` (create and update), `setOrgUnitSites` indirectly via Org Units screen.
- **States**: empty state "No operational sites configured yet" with CTA; search no-match row.
- **Copy**: `SitesPage.tsx#1-44`.

### S04 `/company/org-units` — Organizational Units
- **Access**: company workspace; edit to `canManageStructure`.
- **Purpose**: unit register plus explicit many-to-many Site ↔ Org Unit linking.
- **Regions**: title "Organizational Units"; table columns Organizational Unit, Linked Sites (Many-to-Many), Active Engagements, Actions; "Add Unit" button; "Manage Linked Sites" modal with a checkbox list of sites.
- **Create/edit fields**: Unit Name (English)*, Unit Code*, Unit Name (Arabic), Operational Scope (description), linked site checkboxes.
- **Data**: org units, `siteOrgLinks`, active engagement count per unit.
- **Actions**: `saveOrgUnit` (creates/updates unit and replaces its links), `setOrgUnitSites` (link set replacement).
- **Rules**: a unit may link to many sites and a site to many units; links are unique per (site, unit) pair; removing a link must not delete the unit or the site.
- **States**: empty unit list; no sites available to link.
- **Copy**: `OrgUnitsPage.tsx#1-26`.

### S05 `/company/people` — Workforce Directory
- **Access**: company workspace; add allowed to company workspace personas; activate/suspend only `canActivateDeactivateUsers` (company superadmin).
- **Purpose**: HSE-minimal workforce directory, paginated, with a profile drawer.
- **Regions**: title "Workforce Directory (HSE Minimal Scope)"; search; "Add Person"; table columns Person, Company Role, Engagements, Primary Site, Status, Actions; row opens a profile drawer; suspend/activate control appears only with the capability and otherwise renders the restriction notice.
- **Create fields**: Full Name (English)*, Full Name (Arabic), Email Address*, Job Title, Primary Site, Membership Role.
- **Data**: people, engagements per person, site names.
- **Actions**: `addPerson`, `togglePersonStatus`.
- **States**: no results; suspended rows visually distinct; restricted action notice for company admin.
- **Copy**: `PeoplePage.tsx#1-39`.

### S06 `/company/engagements` — Worker Engagements & Supervisor Coverage
- **Access**: company workspace; save to company workspace personas.
- **Purpose**: multi-engagement workforce register with the locked engagement rules.
- **Regions**: title "Worker Engagements & Supervisor Coverage"; remediation quick-filters driven by `?filter=missing_contractor` and `?filter=missing_supervisor`; table columns Person, Engagement Type & Contractor, Site & Org Unit, Internal Supervisor, Dates, Actions; add/edit modal; supervisor drawer with notes.
- **Fields**: Worker / Person*, Engagement Type (6 locked types)*, Contractor Company (required for `contractor_worker`)*, Site*, Organizational Unit*, Internal Supervisor (conditional), "Designate as Primary Engagement (optional — automatically clears any previous Primary on this worker)", Start Date, End Date (optional), plus a supervisor-note composer ("Append Supervisor Note (notes_only write)").
- **Rules (locked)**: six engagement types `direct_employee`, `contractor_worker`, `temporary_worker`, `consultant`, `intern`, `seconded`; `contractorCompany` mandatory for `contractor_worker` and forced null for every other type; at most one active `isPrimary` engagement per person, and setting one clears any previous primary for that person; site and org unit required; the org unit must belong to the same company.
- **Supervisor access**: `assigned_read` + `notes_only` — a supervisor may read the engagement and append notes, never change employment structure. Notes carry author, timestamp, text.
- **Data**: engagements, people, sites, org units, supervisor notes.
- **Actions**: `saveEngagement`, `addSupervisorNote`.
- **States**: filter with zero rows explains the remediation filter and links back to all engagements.
- **Copy**: `EngagementsPage.tsx#1-50`.

### S07 `/company/access` — Company Access & Delegation Envelope
- **Access**: company workspace; edits to `canManageCompanyAccess` (company superadmin).
- **Purpose**: show and edit a person's effective capability envelope, including the task-level explicit deny demonstration, and manage company invitations.
- **Regions**: title "Company Access & Delegation Envelope"; person selector; per-capability rows showing capability label, scope type and detail, rule state as a 3-state control (inherited / allowed / denied), and the explicit deny reason when denied; invitations table with columns Invitee, Role & Scope, Expires, Status, Action; invitation form (Recipient Name, Email (Simulated Local Invite)); resend action on expired rows; tab `?tab=invitations`.
- **Capability keys**: the seven listed in §4.3.
- **Rules**: the 3-state control must render precedence visually; a task-scope deny must show that it overrides a broader allow; changing a rule to `denied` requires a reason; invitations expire 14 days after issue and an expired invitation can be resent (resets issue date, expiry, status to `pending`).
- **Actions**: `updateAccessRule`, `issueCompanyInvitation`, `resendCompanyInvitation`.
- **Copy**: `CompanyAccessPage.tsx#1-26`.

### S08 `/company/entitlements` — Module Availability
- **Access**: company workspace, read-only for the company; only platform personas change entitlements (see S27).
- **Purpose**: show which modules this company has, for how long, and which targeted exceptions exist.
- **Regions**: title "Module Availability & Entitlements"; "Company-Level Module Availability" cards (module name, description, state, duration days, granted date, expiry); "Targeted Superadmin Exceptions" table (person, capability, rationale, expiry, configured by, active).
- **Data**: `moduleEntitlements`, `superadminExceptions` for the active company.
- **Actions**: none in the company workspace (read-only by design).
- **States**: `planned` modules shown as roadmap with no controls; `expired` shown distinctly.
- **Copy**: `CompanyEntitlementsPage.tsx#1-13`.

### S09 `/hse/overview` — HSE Overview (Anchor screen 2)
- **Access**: all personas with `view_hse_overview`; the default HSE landing for operational roles.
- **Purpose**: management decision support. It must never append a full register.
- **Regions**: (1) title "HSE overview" with a site filter; (2) editorial management attention narrative on a left accent bar, generated from the numbers ("Inspection completion is N points below target, and M corrective actions are overdue." or the meets-target variant); (3) four hairline metric cells: cohort completion `78%` (`42/54`) against a `90%` target, open findings `38` with `4` critical, overdue actions `12` of `27` active, closure review queue `4`; (4) five-stage connected pipeline (Inspection → Finding → Action → Closure Request → Verified Closed) with counts; (5) "Requires management intervention" queue of the 5 highest-priority items with links; (6) two decision charts: "Findings raised vs. closed" (8-week trend) and "Inspection completion by site" against the 90% target, with below-target bars in the coral accent.
- **Data**: `selectHseMetrics` (inspection, finding and action breakdowns; `cohortCompletionPct`, `overallCompletionPct`, `targetPct = 90`, `oldestOverdueDays`, `closedPct`).
- **Actions**: navigate into a record; change site filter; open the HSE workspace from the company workspace.
- **States**: zero-record tenant renders zeroed cells and an empty intervention queue with an explanatory line; site filter with no records renders zeros, not an error.
- **Copy**: `HseOverviewPage.tsx#1-39`.

### S10 `/hse/library` — Global Public Forms Library
- **Access**: all HSE personas; copy action to `canPublishForms` personas is not required (copy creates a draft), but the copy button is hidden for read-only personas per §2.1.
- **Purpose**: five curated starter templates with a mandatory governance caveat.
- **Regions**: title "Global Public Forms Library"; mandatory notice that the templates are technical starting points, not an official OSHA/regulatory publication, and require local technical and legal review; 5 template cards (code, title, category, summary, typical users, version, updated date, section and question counts) with Preview and "Copy to Company Forms".
- **Data**: `publicTemplates` (`LIB-EQP-01` forklift, and the four sibling templates; categories `equipment`, `storage`, `chemical`, `contractor`).
- **Actions**: `copyPublicTemplateToCompany` → new draft, revision 1, remapped section/question ids, title suffixed "(Company Copy)" / "(نسخة الشركة)", code `FRM-0NN`, source template untouched.
- **Copy**: `FormsLibraryPage.tsx#1-10`.

### S11 `/hse/library/:templateId` — Public Template Detail
- **Access**: all HSE personas.
- **Regions**: template header (code, title, version, updated), summary, typical users, governance notice, sections with questions rendered read-only (code, prompt, help, type, required, options, auto-flag rule), "Copy to Company Forms" primary action.
- **States**: unknown template id → not-found line with a link back to the library.
- **Copy**: `PublicTemplateDetailPage.tsx#1-5`.

### S12 `/hse/forms` — Company Forms Register
- **Access**: all HSE personas read; create/clone to company workspace personas; publish gated by `canPublishForms`.
- **Purpose**: the company's own form templates with lifecycle and revisions.
- **Regions**: title "Company Forms"; "New Form" (blank) action; table columns Form Template, Revision, Status, Owner & Updated, Actions; row actions Open builder, Clone Revision; status chips `Draft`, `Published`, `Archived`; revision shown as `Draft · Rev 4` / `Published · Rev 2`.
- **Create fields**: Form Code*, Form Title (English)*, Form Title (Arabic).
- **Rules**: a new blank form starts as `draft`, revision 1, one section ("Primary Field Verification" / "التحقق الميداني الأساسي") with one required yes/no question that auto-flags `high` with evidence required; cloning produces revision + 1 as `draft` with remapped ids and leaves the source revision intact; published revisions are immutable — editing requires a clone.
- **Actions**: `createBlankCompanyForm`, `cloneCompanyFormRevision`, `publishCompanyForm` (from the builder), navigate to builder.
- **States**: no forms → empty state with "New Form" and a link to the library.
- **Copy**: `CompanyFormsPage.tsx#1-25`.

### S13 `/hse/forms/:formId/builder` — Form Builder (Anchor screen 3)
- **Access**: read for all HSE personas; editing for company workspace personas; publishing only `canPublishForms`. For a persona without publish rights the publish control renders disabled with the text "Publish restricted" and the note "Publish permission denied in delegated envelope".
- **Purpose**: three-pane authoring workspace plus a distinct field-worker preview.
- **Regions**:
  1. **Structure outline** (fixed ~256px): form title, revision and status; ordered sections; each section lists its questions with code and short prompt; selection drives the canvas and inspector; add section / add question; reorder by pointer and by `Alt+Up` / `Alt+Down`.
  2. **Authoring canvas** (flexible `1fr`): header "Authoring canvas — English primary with bilingual Arabic labels" with status chip; each section card shows bilingual title/description and its questions; each question card renders the control preview, the question code, the bilingual prompt, the help text, and inline badges for the finding trigger ("Derives <severity> Finding if unsafe"), the conditional rule ("Condition: <question code>"), and the score weight ("Score weight: N pts"); question-level actions duplicate and delete.
  3. **Properties inspector** (~344px): for the selected section or question, progressive disclosure: identity (code, EN prompt, AR prompt, help EN/AR), field type (8 types), required, options list for choice types (EN + AR per option), finding trigger (`autoFlagOnUnsafe`, `unsafeTriggerValue`, `defaultFindingSeverity`, `evidenceRequiredOnFlag`), conditional logic (`dependsOnQuestionCode`, `operator` equals/not_equals, `value`, `effect` show/require/require_evidence), scoring (`scoringWeight`), formula (`formulaExpression`).
  4. **Field worker preview** (`editorMode = 'preview'`): renders the form exactly as the runner would, with live controls per type and no authoring chrome.
  5. **Toolbar**: mode switch Builder | Settings | Field worker preview; "Publish revision" (or the published chip); "Clone Revision"; save feedback.
- **Field types (8, locked)**: `yes_no`, `single_choice`, `multi_choice`, `text`, `number`, `date`, `photo`, `repeating_group`.
- **Rules**: codes are unique within the form (`S-1`, `Q-1.1`); a conditional rule must reference an existing question code that appears earlier in the form; choice types require at least one option; a question with `autoFlagOnUnsafe` must have `defaultFindingSeverity`; publish sets `status = published` and stamps `updatedAt`; saving a published form must not mutate the published revision in place (see DECISION-6).
- **Actions**: `saveCompanyForm`, `publishCompanyForm`, `cloneCompanyFormRevision`.
- **Copy**: `FormBuilderPage.tsx#1-75`.

### S14 `/hse/inspections` — Inspections Register
- **Access**: all HSE personas; "Start inspection" only `canStartInspection`.
- **Regions**: title "Inspections Register"; status tabs All / Completed / In progress / Queued with counts; search; site filter; table columns Inspection & Source Form, Site, Inspector, Status, Date, Action; footer "Showing X of Y records (Page n/m)"; "Start new inspection" primary action.
- **Data**: tenant inspections; counts `64` total = `42` completed + `12` in progress + `10` queued in the reference dataset.
- **Rules**: rows open the detail page; in-progress rows offer "Continue in runner"; the register is tenant-scoped.
- **Copy**: `InspectionsPages.tsx#1-53` (shared with S15-S17).

### S15 `/hse/inspections/new` — Start New Field Inspection
- **Access**: `canStartInspection` personas (owner, company superadmin, company admin, inspector, closure reviewer).
- **Purpose**: create an in-progress inspection from a published company form at a site.
- **Regions**: title "Start New Field Inspection"; step 1 "Select the form" as a radio list of published company forms only (title, code, revision, summary); step 2 "Select the site" as a radio list of in-scope sites (name, code, location) — for `company_admin` the list is restricted to the delegated sites (`site-nsm-pn`, `site-nsm-c2`); "Specific Bay / Facility Area" text input; "Assigned Inspector" selector defaulting to the acting person; primary "Start inspection" action that creates the record and routes to the runner.
- **Blocking empty state**: "Required Site or Published Form Setup Missing" with links to `/company/sites` and `/hse/forms`, shown when there is no published form or no in-scope site.
- **Creation rules**: new inspection code `INS-2026-<count+101>` zero-padded to 3; status `in_progress`; `inCurrentCohort = true`; `scheduledDate = asOfDate`; facility area falls back to the site location; title falls back to `<form title> — <site name>`; one empty response is pre-created per question carrying question code, section titles, prompt, and the question's default finding severity.
- **Actions**: `startInspection`.

### S16 `/hse/inspections/:inspectionId` — Inspection Detail (completed record)
- **Access**: all HSE personas.
- **Purpose**: the immutable record of a submitted inspection and the findings it produced.
- **Regions**: header with code, title, status chip, form code + revision, site, facility area, inspector, scheduled and completed dates; "Recorded Inspection Responses" grouped by section, each question with code, prompt, the recorded answer, a flag marker when it was flagged, the note, and its evidence thumbnails; "Derived findings" list linking to each finding; review note block when present.
- **States**: not found in active tenant → explanatory line with a link back to the register; in-progress records offer "Continue in runner" instead of a static answer list.
- **Data**: inspection, responses, derived findings, review note.

### S17 `/hse/inspections/:inspectionId/runner` — Field Inspection Runner
- **Access**: `canStartInspection` personas; the assigned inspector is the expected user.
- **Purpose**: touch-first execution of the inspection in the field.
- **Regions**: sticky header with inspection code, form title, site, progress (`answered / total`, percentage); section-by-section question cards with large controls (≥48px; the prototype uses `min-h-[50px]` response buttons and `min-h-[46px]` sticky actions); per-question: prompt, required marker, help text, the control for its type, an optional note field, a "Flag answer to derive a Finding" checkbox, and "Attach simulated photo evidence" that appends an evidence record; sticky bottom bar with "Save draft" and "Submit inspection".
- **Answer model**: every response keeps `questionId`, `questionCode`, section titles, prompts, `value` (string), `flagged`, `flagNote`, `suggestedSeverity` (from the question's `defaultFindingSeverity`), `evidence[]`.
- **Submit rules**: submitting with `responses` marks the inspection `completed`, stamps `completedDate`, stores responses, and derives one finding per flagged response (see §7.3); the new finding ids are recorded on the inspection as `derivedFindingIds`; an activity feed entry is appended.
- **Draft rule**: "Save draft" persists the response array without changing status.
- **Actions**: `saveInspectionDraft`, `submitInspection`.
- **States**: unsaved changes warning on leave; offline is out of scope (DECISION-9).

### S18 `/hse/findings` — Findings Register
- **Access**: all HSE personas.
- **Regions**: title "Findings Register"; status tabs Open / Under review / Closed / All with counts; search; severity filter (critical, high, medium, low); site filter; table columns Finding, Site, Source Inspection, Severity, Status, Linked Action, Due / SLA; pagination footer.
- **Data**: `159` total = `38` open (4 critical, 11 high, 15 medium, 8 low) + `9` under review + `112` closed in the reference dataset.
- **Rules**: severity always renders as icon + label (never colour alone); due column uses relative SLA labels; rows link to the case file.

### S19 `/hse/findings/:findingId` — Finding Case File (Anchor screen 4a)
- **Access**: all HSE personas; "Create corrective action" only `canCreateCorrectiveAction`.
- **Purpose**: forensic case file with full traceability from inspection to question to answer.
- **Regions** (two columns, 8/4): left — title, severity, status, "Recorded non-conformance observation" (description EN/AR), "Source inspection & question traceability" (source inspection code and link, form revision, section, question code, question text, triggering answer), evidence cards, "Case activity & audit trail" timeline (timestamp, actor, role, action, note); right — "Ownership & SLA" (owner, raised date, due date, relative SLA, closed date), "Linked Corrective Actions" with codes, statuses and links, and the "Create Corrective Action" action.
- **Create Corrective Action modal fields**: Corrective Action Title*, Corrective Work Scope & Verification Criteria*, Action Assignee (Executes Work)*, Independent Closure Reviewer*, Priority, Target Closure Due Date.
- **Validation**: assignee and reviewer must be different people — the store throws "Assignee and Closure Reviewer must be distinct people."; title and scope required; due date required and not before `asOfDate`.
- **Creation rules**: new action code `ACT-NNN`; status `open`; copies site and facility area from the finding; `createdDate` and `responseDueDate` = `asOfDate`; `dueDate` from the form; timeline entry "Corrective Action created from <FND> · Assignee · Independent Reviewer"; the finding gains `linkedActionIds` and a timeline entry.
- **Actions**: `createCorrectiveActionFromFinding`.
- **States**: finding with no linked action shows the create CTA; with linked actions shows them and keeps the CTA available (a finding may spawn more than one action).

### S20 `/hse/actions` — Corrective Actions Register
- **Access**: all HSE personas; the register is the default route for `action_assignee` and `closure_reviewer`.
- **Regions**: title "Corrective Actions Register"; tabs driven by `?filter` (default `active`) with counts; "My assigned / review queue" toggle; search; site filter; table columns ID & Corrective Action, Origin Chain, Site, Assignee, Independent Reviewer, Lifecycle, Due; pagination footer.
- **Data**: `111` total = `7` open + `16` in progress + `4` closure requested + `84` closed; `27` active; `12` overdue (3 open + 7 in progress + 2 closure requested) in the reference dataset.
- **Rules**: overdue rows use the critical token and an icon; the origin chain renders `<ACT> ← <FND> ← <INS>`; "My assigned / review queue" filters to actions where the acting person is assignee or reviewer.

### S21 `/hse/actions/:actionId` — Corrective Action Case File (Anchor screen 4b)
- **Access**: all HSE personas; available actions depend on role and record state (§2.1, §7.4).
- **Regions** (8/4): left — header (title, priority, status, origin chain, site, facility area), lifecycle stepper of four steps (`Open` → `In Progress` → `Closure Requested` → `Verified Closed`) with the current step marked, "Corrective work scope & traceability", "Remediation & verification evidence" (evidence cards including simulated completion photo), "Audit history & lifecycle log" (every transition with actor, role, timestamp, note); right — "Separation of duties & SLA dates" (assignee, independent reviewer, created, response due, closure due, relative SLA, closed date), the last return reason banner when present, and the role-gated action block.
- **Role-gated actions**:
  - status `open` and (assignee or admin persona) → "Start Work (Move to In Progress)" with helper "Acknowledges assignment and logs active remediation."
  - status `in_progress` and (assignee or admin persona) → work update textarea (placeholder "Describe completed corrective work, parts installed, and verification test..."), "Attach simulated completion photo evidence" checkbox, and "Request Closure Verification".
  - status `closure_requested` and reviewer allowed → "Approve & Close Action" and "Return to Assignee".
  - status `closure_requested` and reviewer denied → the denial reason is shown instead of the two buttons (independent-review text, or "Denied (Fail-Closed): Task-level Explicit Deny on High/Critical closure verification overrides broader Site Allow." for the company admin on critical/high).
- **Return rule**: a return requires a non-empty reason; the prototype blocks with "A clear return reason is mandatory before returning a Closure Request to the assignee."; a successful return sets status `in_progress` and stores `lastReturnReason` plus a timeline note "Return reason: <text>".
- **Close rule**: closing stamps `closedDate = asOfDate`; the store refuses self-closure by the assignee persona.
- **Actions**: `advanceActionProgress`, `returnActionToAssignee`.
- **States**: not found in active tenant; closed actions render read-only with no action block.

### S22 `/hse/reports` — Reports & CSV Export
- **Access**: all HSE personas.
- **Regions**: title "HSE Operational Reports & CSV Export"; dataset selector (Inspections | Findings | Corrective Actions); site filter; explicit metric denominator definitions block (each metric with its numerator, denominator and rounding); multi-site rollup table with columns Site, Workforce, Supervisor Cov., Cohort Completion, Open Findings; per-dataset register table (columns per dataset, see below); "Export CSV (Tenant-Scoped)" with success line naming the row count and file name.
- **CSV rules**: UTF-8 with BOM (`\uFEFF`) so Excel renders Arabic; comma separated; values containing comma, quote or newline are quoted with doubled quotes; file name `sentriq-<tenant-code-lowercase>-<dataset>-<asOfDate>.csv`; rows strictly the active tenant and the current site filter.
- **CSV columns, exact order**: Actions — `TenantCode, ActionCode, Title, Priority, Status, Site, Assignee, IndependentReviewer, SourceFinding, SourceInspection, DueDate`. Findings — `TenantCode, FindingCode, Title, Severity, Status, Site, Owner, SourceInspection, SourceQuestion, RaisedDate, DueDate`. Inspections — `TenantCode, InspectionCode, Title, FormCode, FormRevision, Site, Inspector, Status, InDueStartedCohort, Date`.
- **Data**: `selectHseMetrics`, `selectSiteRollups`, tenant-scoped collections.
- **States**: zero rows → export produces a header-only file and the success line says 0 records.

### S23 `/hse/hazards-risk` — Planned module (Priority 4)
- **Access**: all HSE personas.
- **Purpose**: honest roadmap placeholder; no data, no controls.
- **Regions**: title "Hazards & Risk Register"; roadmap panel "Site Hazard Register & Control Assessment (Phase 4)" with what is planned and an explicit "not available in this release" statement; all controls disabled.
- **Copy**: `PlannedModulesPages.tsx#1-20`.

### S24 `/hse/incidents` — Planned module (Priority 5, last)
- Same shape as S23 for "Incident Management" / "Incident Reporting & Root-Cause Investigation (Phase 5)".

### S25 `/platform/overview` — Platform Overview
- **Access**: platform owner and platform subowner.
- **Purpose**: SaaS control plane summary.
- **Regions**: title "Platform Overview"; "Tenant Portfolio" summary cells (companies, active vs suspended, modules enabled, pending platform invitations, operators); governance note; quick links into companies, operators, invitations.
- **Data**: `state.companies`, `state.platformOperators`, `state.platformInvitations`, `state.moduleEntitlements`.
- **Actions**: navigation only.

### S26 `/platform/companies` — Tenant Companies
- **Access**: platform owner and subowner.
- **Regions**: title "Tenant Companies"; "Provision company" action; table columns Company & Code, Primary Superadmin, Active Modules, Status, Actions; row actions open company detail, suspend/activate, enter tenant context.
- **Provision modal fields**: Company Name (English)*, Tenant Code*, Company Name (Arabic), Industry, Region, Initial Superadmin Name*, Superadmin Email (Simulated Invite)*.
- **Provision rules**: creates the company (`profileComplete = true`, `activeSince = current month`, timezone `Asia/Riyadh (UTC+03:00)`, generated registration number `CR-xxxxxxxx`), one `hse_core` entitlement `enabled` for 365 days expiring one year after `asOfDate`, and one pending platform invitation for the named superadmin expiring 14 days after `asOfDate`.
- **Actions**: `provisionDemoCompany`, `toggleCompanyStatus`, `switchCompany`.

### S27 `/platform/companies/:companyId` — Company Detail (runtime configuration)
- **Access**: platform owner and subowner.
- **Regions**: company header (name, code, legal name, registration number, industry, region, timezone, status, primary superadmin); "Company Module Availability (Runtime Configurable)" — one row per module with state control (`enabled` / `disabled` / `planned`), "Days:" numeric input, "Expiry:" date input; "Targeted Superadmin Exceptions" — table plus an add form with Capability / Module Exception, Governance Rationale, Exception Expiry Date; "Enter tenant context" action.
- **Rules**: changing days or expiry is an immediate entitlement patch; an exception records target person, capability, rationale, expiry, configured by, active = true; entering the tenant sets the active company and lands in the company workspace.
- **Actions**: `updateModuleEntitlement`, `addSuperadminException`, `switchCompany`.

### S28 `/platform/operators` — Platform Operators
- **Access**: platform owner and subowner, but only the owner may add or deactivate a subowner.
- **Regions**: title "Platform Operators"; "Add Subowner" action (owner only; absent otherwise); table columns Operator, Platform Role, MFA Posture, Last Logged Action, Status, Action; deactivate/activate action on subowner rows only.
- **Rules**: the owner row cannot be deactivated; every operator carries `mfaStatus = verified_aal2`; a subowner added here starts `active` with a "Provisioned by Platform Owner (simulated)" last action.
- **Actions**: `addPlatformSubowner`, `togglePlatformOperatorStatus` (both no-op for non-owners at store level).

### S29 `/platform/invitations` — Platform Invitations
- **Access**: platform owner and subowner.
- **Regions**: title "Platform Invitations"; "Issue invitation" action; table columns Invitee, Target Company, Role Scope, Expires, Status, Action; revoke action on pending rows; issue form fields Target Tenant Company, Recipient Name*, Recipient Email (No real email sent)*, role scope (`company_superadmin` | `company_admin`).
- **Rules**: new invitations are `pending`, issued `asOfDate`, expiring 14 days later; revoke sets `revoked`; re-issuing a revoked invitation sets it back to `pending` and refreshes the issue date.
- **Actions**: `issuePlatformInvitation`, `updatePlatformInvitationStatus`.

### S30 `/platform/access` — Platform Access & Governance Model
- **Access**: platform owner and subowner.
- **Regions**: title "Platform Access & Governance Model"; a matrix of rows per role (Platform Owner, Platform Subowner, Company Superadmin, Company Admin, Inspector, Action Assignee, Closure Reviewer) with columns Role, Workspace Visibility, Key Governance Boundary, expressed as readable statements (for example: the subowner cannot add or deactivate subowners; the company admin cannot activate or suspend users or publish forms; the action assignee cannot close their own action).
- **Purpose**: a documented governance summary, not an editable screen.
- **Copy**: `PlatformPages.tsx#1-113`.

## 7. State machines

### 7.1 Company form lifecycle
`draft` → (`publishCompanyForm`) → `published` → (`archive`, see DECISION-6) → `archived`. `published` → (`cloneCompanyFormRevision`) → new record at revision + 1 in `draft`; the published record is untouched. Publishing is allowed only with `canPublishForms`. Editing a published revision in place is not allowed.

### 7.2 Inspection lifecycle
`queued` → (`startInspection`) → `in_progress` → (`submitInspection`) → `completed`. A submitted inspection is immutable. `inCurrentCohort` decides whether the record counts toward the cohort completion metric (42/54); overall completion is computed across all records (42/64).

### 7.3 Finding derivation (submit inspection)
For every response with `flagged = true`: create a finding with `titleEn = flagNote || "Non-compliant response on <questionCode>: <prompt>"`, `titleAr` the Arabic equivalent, description `flagNote || "Derived automatically from flagged inspection answer (<value>) during <inspection code>."`, `severity = response.suggestedSeverity`, `status = open`, `ownerId = 'per-nsm-006'` with `ownerName = site.siteLeadName` (DECISION-4), `raisedDate = asOfDate`, `dueDate = asOfDate + 7 days`, full source traceability (inspection id and code, form revision, section EN/AR, question code, question EN/AR, answer), the response evidence, empty `linkedActionIds`, and one timeline entry. Codes are `FND-<findings.length + 201 + index>` zero-padded.

### 7.4 Corrective action lifecycle
`open` → `in_progress` → `closure_requested` → `closed`, with `closure_requested` → `in_progress` as a return. Guards: in-progress requires the assignee or an admin persona; closure request requires the assignee or an admin persona; close requires `canCloseOrReturnAction` and a reviewer who is not the assignee; return requires the same reviewer rights plus a non-empty reason. Every transition appends an audit timeline event with actor name, actor role, timestamp, the bilingual action text, and the note.

### 7.5 Finding status
`open` → `under_review` → `closed`. Creating a corrective action does not change finding status; closing the last linked action does not auto-close the finding (DECISION-5). The reference dataset carries all three states.

### 7.6 Invitations
Company invitations: `pending` → `accepted` | `expired` | `revoked`; resending an expired invitation returns it to `pending` with a fresh 14-day expiry. Platform invitations: `pending` → `accepted` | `expired` | `revoked`.

### 7.7 Engagement status
`active` → `ended` (end date set). Ending an engagement must revoke any supervisor-only delegation attached to it (the current database already has `private.revoke_delegations_on_engagement_end`; keep that behaviour).

### 7.8 Company and operator status
Company: `active` ↔ `suspended` (platform personas). Operator: `active` ↔ `deactivated` (platform owner only, never the owner row).

## 8. Acceptance criteria that must hold after implementation

Carried from the prototype's QA report (`docs/QA_REPORT.md`), re-expressed as product acceptance for the three repos:

1. Three workspaces exist and are visibly distinct; the platform workspace is invisible to company and HSE personas.
2. Company Home is a setup/administration surface, not an HSE dashboard clone.
3. HSE Overview contains no full register.
4. Forms library, template detail, company forms, builder with three panes and a distinct worker preview all exist.
5. Inspections register, start flow, detail and runner exist; the runner is usable at 390×844 with ≥48px controls.
6. Findings and Corrective Actions each have a register and a dedicated case file with full source traceability.
7. Reports export a tenant-scoped UTF-8-BOM CSV with the exact columns in S22.
8. Hazards & Risk and Incidents are clearly planned and non-functional.
9. Tenant A never sees tenant B records in any view, search or export.
10. Subowner cannot manage subowners; company admin cannot activate/suspend users, cannot publish forms, and fails closed on critical/high closure; assignee cannot self-close; return requires a reason.
11. Setup readiness, site rollups and HSE metrics recompute from one store after any mutation.
12. Arabic RTL renders every screen with codes and dates wrapped bidi-isolated, with no horizontal overflow at 1280 and 390 widths.
13. No persona switcher, review banner or watermark is visible in customer-facing chrome.
14. Relative labels derive from a single server-provided `asOfDate`, not the browser clock (DECISION-1).
