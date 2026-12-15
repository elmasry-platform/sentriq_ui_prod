# Decisions taken while building the new journey

Every entry is a place where SPEC, CONTRACT, GAPS or the prototype left a choice
open, the choice made, and one line of why. Precedence applied: prototype source
first, then CONTRACT §9, then the more specific document, then the database over
the backend over the frontend.

## Applied so far

**D1 — Composed sentences with no string-table entry render as labelled figures.**
"3 of 7 complete · 43%" and the overview's attention sentence have no row in
COPY.md, and inventing Arabic for them would breach the rule against hand-typed
translation, so they render as label + value + unit in both languages.
(GAPS B3.21: COPY.md is incomplete; see D2.)

**D2 — COPY.md is not the whole string inventory.** It is extracted from
`t('en','ar')` calls only, so it misses copy held in object literals, notably the
badge and severity tables in `Badges.tsx`. Those strings are taken from the
prototype source, which is the same approved wording, and are kept in
`lib/sentriq/journey/status.ts` and `severity.ts` rather than in the generated
catalogue.

**D3 — Legacy statuses are first-class.** Rows still carry the older vocabulary
(findings `action_created`/`resolved`, inspections `draft`/`submitted`/
`in_review`/`returned`/`approved`), so `status.ts` labels every stored code and
buckets it: `action_created` → Open because creating an action does not change
finding status (CONTRACT DECISION-5), `resolved` → Closed, `draft` → Queued,
`submitted`/`approved` → Completed, `in_review`/`returned` → In progress.

**D4 — An unknown status code prints itself, never a guess.** A status the
catalogue does not know renders as the raw code in a neutral chip, so a future
server value appears in review instead of blanking a cell.

**D5 — Registers filter one stored status at a time.** The list endpoints filter
by a single status, so a tab asks for its own status and legacy rows stay
visible under All with their own label, rather than being silently dropped by a
client-side bucket the server cannot honour.

**D6 — `/signin` is the real door.** The prototype's persona cards, tenant
selector and seed reset are the review utility, which acceptance criterion 13
forbids in customer chrome, so the route hands over to the app's authenticated
sign-in.

**D7 — The public home stays at `/`.** The prototype redirects `/` to
`/company/home` because it is a single-purpose SPA; this repo has a public home,
so `/company`, `/hse` and `/platform` redirect to their workspace homes instead.

**D8 — Capability keys are the database's dotted list.** CONTRACT §0.1's flat
names are not this product's permissions. The UI checks only the dotted keys the
database published, and `can()` denies any key the envelope does not carry, so an
unshipped key closes a control instead of opening it.

**D9 — The no-mock guard now looks for a use, not the word.** The approved copy
contains the review sentence that mentions `localStorage` in prose; the guard
matches a property read or method call, which still catches every real use in
`app/layout.tsx`, `lib/portal/i18n.tsx` and `lib/sentriq/language.ts`.

**D10 — `GET /v1/sites` is read as a page.** The backend's journey surface
returns `{items, nextCursor}`, so `listSites` returns the page and
`listAllSites` follows the cursor verbatim; a screen that names sites needs all
of them, not the first hundred.

## Still to decide with their screens

- Archive control on a form (GAPS B1.1), inspection review (B1.4), who moves a
  finding to `under_review` (B1.3), the derived-finding SLA (B2.8), whether
  disabled modules hide their screens (B2.12), evidence limits in the runner
  (B2.18), and the stale-revision conflict state on the action case file (B1.6).
