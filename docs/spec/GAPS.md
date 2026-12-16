# GAPS.md — what the three mains cannot do today, and what the prototype leaves open

Two lists. **Part A** is work: things the prototype requires that `sentriq_ui_prod`, `sentriq_backend` and `sentriq` cannot do on their current `main`. **Part B** is ambiguity: places where the prototype itself does not decide, so an implementer following it literally would have to invent something. Part B items are numbered so the owner can answer them in one pass.

---

## Part A — capability gaps in the three repositories

### A1. Database (`sentriq` main)

1. **No per-person tri-state access rule.** The database models permission inheritance through profiles, decisions and delegation envelopes, but not the `inherited | allowed | denied` rule per capability per person per scope that the Company Access screen edits. `iam.company_access_rules` does not exist.
2. **No HSE journey columns.** `hse.findings` has six columns (id, inspection_id, priority, status, created_by, created_at). It cannot store a title, description, severity, site, owner, due date or the inspection→section→question→answer traceability the case file renders. Same for `hse.corrective_actions` (no assignee/reviewer pair, no due date, no scope, no titles) and `hse.inspections` (no code, inspector, facility area, form snapshot, cohort flag or response array).
3. **No separation-of-duties constraint.** Nothing in the database prevents the same person being assignee and reviewer, or an assignee closing their own action.
4. **No public template library.** `hse.form_templates` is company-scoped only; the five library templates have no home.
5. **No site↔org-unit many-to-many.** `core.sites.org_unit_id` is a single link; the prototype requires 14 links across 9 units and 5 sites.
6. **No engagement invariants in the database.** One primary engagement per person, contractor-company required for contractor workers, and org-unit-belongs-to-site are all absent.
7. **No supervisor notes.** `assigned_read` / `notes_only` supervisor access has no storage.
8. **No platform invitation table** distinct from company invitations, and `iam.platform_operators` has no name, email, MFA posture or last-action fields.
9. **No superadmin exception records** (only capability limits, which cap, they do not grant).
10. **No module keys or runtime duration** on tenant entitlements for the five modules the screens name.
11. **No dashboard or report RPCs.** Every KPI in the prototype would have to be computed client-side from raw rows, which breaks the "one store, server-computed" requirement.
12. **`audit.events` cannot render a case-file timeline** — no record type/id, no bilingual action text, no before/after.

### A2. Backend (`sentriq_backend` main)

1. **No inspections surface at all.** There is no inspections controller; the runner, the register and the detail page have nothing to call.
2. **No platform surface.** Companies, operators, platform invitations, entitlements and exceptions have no endpoints; today the UI reaches some of this through PostgREST with an RPC.
3. **No company workspace surface.** Sites, org units, people, engagements, access rules and company invitations have no backend endpoints — the current portal writes through PostgREST directly.
4. **Findings are read-only and thin** (`GET /v1/findings` only), and the filter set does not cover severity, site, inspection or text search.
5. **Corrective actions have no transition endpoint.** `PATCH /v1/actions/{id}` exists but nothing enforces the four-step lifecycle, the revision guard, the reason requirement or the reviewer capability.
6. **No dashboard endpoints** and **no CSV export**.
7. **No library-template endpoints** and no "copy from template" path.
8. **Form publish is a three-call chain** (submit → approve → status) with no atomic publish, so the UI's single "Publish revision" has no safe server equivalent yet.
9. **No `/v1/me` or `/v1/me/tenants`**, so the client cannot learn its own identity, role and enterable tenants from the backend.

### A3. Frontend (`sentriq_ui_prod` main)

1. **Different information architecture.** The current app is `app/portal/**` with 24 pages grouped as owner / subowner / superadmin / admin / employee / dashboard / forms / inspections / findings / actions / reports / login / accept. The new journey is 30 routes in three named workspaces with a different navigation tree. This is a rebuild of the shell, not a reskin.
2. **No HSE workspace as a distinct space**, no company-workspace setup screens (sites, org units, people, engagements), no access-delegation inspector, no module-availability screen.
3. **No form builder.** The current portal has `inspection-builder.tsx` but not the three-pane authoring workspace with structure outline, bilingual canvas, properties inspector, conditional logic, scoring and worker preview.
4. **No field runner** with touch-sized controls, draft save, flag-to-finding and evidence attach.
5. **No case files.** Findings and actions are tables today; the journey needs the two-column forensic layouts with traceability and audit timelines.
6. **No design system.** The current app has no token layer equivalent to the prototype's `src/styles/tokens.css`, no badge system that pairs icon + label + border for every state, and no bidi wrapper component.
7. **No RTL/i18n guarantee at the journey's level.** Some Arabic strings and a `lib/portal/copy.ts` exist; the prototype needs 792 bilingual strings, logical-property layout, mirrored directional icons and bidi-isolated codes on every screen. I did not verify the current app's RTL rendering screen by screen — treat this as unproven until the frontend task runs it in Arabic.
8. **No review-mode isolation.** The prototype keeps persona switching behind `Alt+R` / `/signin` / `?review=1`; the current app has persona-shaped routes that must not survive into the new shell.

### A4. Cross-cutting

1. **No shared contract artifact.** The three repos share a database but not a generated type set; the journey needs one source of truth for the API shapes (CONTRACT.md) or the frontend will drift from the backend.
2. **Evidence is simulated** end to end today (no upload path exercised by the journey's screens).
3. **No email delivery** for either invitation kind; both are labelled simulated in the prototype.

---

## Part B — ambiguities inside the prototype

### B1. Contradictions between the prototype's own artifacts

1. **Form status vocabulary.** `CompanyForm.status` is `draft | published | archived`, and the README lists "Draft, Published, Archived" as the lifecycle, but no screen offers an archive action and no copy string exists for it. Decision needed: is archive part of this journey? (CONTRACT DECISION-6 assumes "yes, but no UI yet".)
2. **`in_review` form status.** The database and the older prototype have `in_review`; the v2 type does not. The approval chain (submit → approve) is therefore invisible in the UI. Decision needed: does the owner want the two-step approval visible, or is single-click publish the intended product?
3. **Finding status `under_review`.** It exists in the data and in the register tabs (9 records) but no control anywhere moves a finding into or out of it. Decision needed: who sets it, and from where.
4. **Inspection review.** `Inspection.reviewNote` exists and the case file renders it, but v2 has no approve/return control for inspections (v1 had one). Decision needed: is inspection review in scope for this journey or deliberately dropped?
5. **Return reason length.** v1 required ≥5 characters; v2 only requires non-empty. CONTRACT DECISION-3 picks 5.
6. **Stale-revision conflict.** v1 simulated a conflict (`stale_revision`) in the UI; v2's store has no revision guard on actions at all, though the database column exists. CONTRACT keeps the guard; the UI needs a visible conflict state if the guard is real.

### B2. Undefined rules the implementer must not invent

7. **Derived finding owner.** The store hardcodes `ownerId: 'per-nsm-006'` and `ownerName: site.siteLeadName`. Those disagree. CONTRACT DECISION-4 picks the site lead, falling back to the acting inspector.
8. **Derived finding due date.** Hardcoded `2026-12-22`, exactly seven days after `asOfDate`. No rule is stated. Decision needed: is +7 days the SLA for every severity, or should it follow the severity (for example critical 1 day, high 3, medium 7, low 14)?
9. **Who may be a closure reviewer.** The prototype allows the company superadmin, the closure reviewer persona, and (for low/medium) the company admin. It never states whether the reviewer must hold a specific membership role, or whether the reviewer must be independent of the *finding owner* as well as the assignee.
10. **Company admin's critical/high deny.** The deny is expressed as a task-scope rule in copy and as a persona check in code. Decision needed: is it a data rule (a real `iam.company_access_rules` row per admin) or a role rule? The former is auditable, the latter is simpler.
11. **Platform subowner in the company workspace.** `canAccessCompanyWorkspace` is true for the subowner, but every company mutation is false, so the subowner can enter a tenant and see everything read-only. Is that intended, or should the subowner be platform-only?
12. **Entitlement gating.** The journey shows module availability but never enforces it: a tenant with `hse_core` disabled still sees every HSE screen. Decision needed: should disabled modules hide their screens, and what does the user see instead?
13. **Activity feed coverage.** Only inspection submit and action transitions append activity. Site, org-unit, person, engagement, form and access mutations do not, so Company Home's "Recent activity" stays stale after setup work. Decision needed: append on every mutation (recommended) or rename the block.
14. **Notification and email.** Invitations are "simulated local invite" and "no real email sent". Decision needed: does this journey send real email (company invitation, platform invitation, closure request, return), or stay silent until a later phase?
15. **Deletion and archival.** Nothing in the journey deletes anything: no site delete, no person delete, no form delete, no finding cancel. Is soft-delete/archival expected now or later?
16. **Search scope.** Every register has its own search box; there is no global search. `Ctrl+K` is listed in the QA report as a keyboard check but no command palette exists in the source. Decision needed: drop the claim or build the palette.
17. **Strict submit.** The runner lets a user submit with unanswered required questions (no gate in the source). CONTRACT DECISION-8 keeps the server permissive and the client strict. Confirm.
18. **Evidence limits.** No file type list, no size cap, no count cap per response is stated in the prototype. The database bucket has limits from migration 056; the UI must state them.
19. **Time zone.** The demo pins `Asia/Riyadh` for provisioned companies while the seeded tenant shows a timezone string; SLA labels are date-only. Decision needed: is the tenant timezone authoritative for "due today"?
20. **`asOfDate`.** Hardcoded `2026-12-15` everywhere. In production it must come from the server. Any screen that prints a relative label before the first API response must render nothing rather than a device-clock guess.

### B3. Things I could not verify in this run

21. **The 26 screenshots were not opened.** Every visual claim in SPEC.md comes from source code and the written design system, not from the PNGs. If the owner's intent includes a visual detail that lives only in a screenshot (spacing, chart shape, a control that exists only in an image), the frontend task should diff against the PNGs before building.
22. **The applied database may differ from the migrations.** The diff in SCHEMA.md §4 is from migration source. A `supabase db pull`/`db diff` against the linked project must confirm it before the first migration is written.
23. **`sentriq_ui_prod` RTL quality** is unproven (see A3.7). The frontend task must render every new screen in Arabic before calling it done.
24. **`hse.invitations` vs a company-invitation table** — the existing table's columns were not read in full; SCHEMA.md treats it as "add columns if missing" rather than assuming a shape.

---

## Part C — the questions, consolidated

If the owner answers nothing else, answer these seven, because each one changes code that is expensive to change later:

1. Form lifecycle: single-click publish, or visible submit → approve? And is archive in scope? (B1.1, B1.2)
2. Who sets a finding to `under_review`, and is inspection review (approve/return with a note) part of this journey? (B1.3, B1.4)
3. Derived finding SLA: flat +7 days, or per severity? (B2.8)
4. Is the company admin's critical/high closure deny a data rule or a role rule? (B2.10)
5. Do disabled modules hide their screens? (B2.12)
6. Do this journey's invitations send real email? (B2.14)
7. May a user submit an inspection with unanswered required questions? (B2.17)
