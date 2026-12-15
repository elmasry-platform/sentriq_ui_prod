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

**D11 — A record id travels in the query string.** The app is a static export
for Cloudflare Pages, and a static export cannot build a dynamic segment. So
`/hse/findings/:findingId` ships as `/hse/findings/detail?findingId=`, and every
link builds the query from the id it already holds. The alternative — a catch-all
route with a client-side router — would put the whole journey behind a hydration
step for no gain.

**D12 — The exception beneficiary is an email, not a membership id.** A platform
operator has no endpoint that lists another tenant's people, so a paste field for
a membership id would be a field nobody can fill. The call sends `targetEmail`
(`targetPersonId` or `targetEmail`, exactly one, is the server's rule), and the
two refusals render as their own lines rather than one generic failure:
`person_not_found` says no member of this company uses that address, and
`ambiguous_person` says more than one member matches and to use the address on
the member's own record. This answers GAPS DECISION-4.

**D13 — The four platform writes are addressed by id or natural key.** The
segment is an entitlement id or a module key (this screen sends the key, because
an operator knows the module, not the row), an operator id or the operator's
email, and an invitation id or the recipient's email with `companyId` in the
body, because an address is unique only inside a tenant. The exception
beneficiary is the one that stays a body field. Every segment is encoded once, in
`lib/sentriq/journey/paths.ts`, so an `@` or a `+` cannot break a path and a key
containing a slash cannot become a second segment. The four not-found answers
(404) and the four ambiguous answers (409, "choose by id") render as eight
distinct sentences, taken from the server's own English and Arabic, because they
are eight different instructions.

**D14 — Every save sends the revision it read.** The runner keeps the revision
from each response and sends it on the next save. The server bumps the revision
and reads it back, so a save that does not thread it fails on every second write
with `409 stale_revision` — a conflict the field inspector would read as data
loss.

**D15 — 232 journey strings are English-only, and the count is checked.** The
approved Arabic is COPY.md's 792 rows. The journey's new surfaces (engagements,
the capability envelope, access rules) and its own loading, empty and validation
lines are not in that source, and Arabic is never hand-written in this repo. Those
strings render in English on an Arabic screen.

The prototype's own bilingual copy arrived as `docs/spec/prototype-arabic-copy.json`
(1,296 `t(en, ar)` pairs extracted verbatim, 1,074 distinct English strings) and was
matched against the gap by exact English, then by normalized text only, never by
meaning: it covers 2 of the original 233 (one exact, one normalized), which is
recorded in `lib/sentriq/journey/copy-ar-prototype.ts` with that provenance. The
prototype is a different corpus — it carries no "Loading" or "Try again" at all —
so the journey's own wording is largely its own, and the remaining 231 strings have
no approved Arabic anywhere.

A table header row is translated only when every label in it has approved Arabic,
otherwise the whole row stays English (`useJourneyHead`): a row that mixes scripts
reads as a broken screen rather than as a known gap. The same rule is why the sidebar's
group headings stay English while their items are Arabic.

`scripts/copy-gap.mjs` writes the inventory to `docs/spec/COPY-GAP.md` and
`copy-gap.test.ts` fails when the file and the screens disagree, so the gap is known
and bounded instead of silent. It counts both literal `t("...")` call sites and the
label arrays passed to the header-row helper. The fix is approved Arabic for those
232; nothing in this PR invents any.

**D16 — This repo has no lint gate.** There is no lint script and no eslint
binary, so `pnpm lint` fails outright. The gates for this change are typecheck,
the test suite and the build. Adding a linter on top of an existing codebase
inside the same change as thirty screens would turn the review into a style
argument; it is a separate piece of work.

## Still to decide with their screens

- Archive control on a form (GAPS B1.1), inspection review (B1.4), who moves a
  finding to `under_review` (B1.3), whether disabled modules hide their screens
  (B2.12), evidence limits in the runner (B2.18), and the stale-revision conflict
  state on the action case file (B1.6).
- Answered by the parent and applied: the derived-finding owner (site lead, with
  the acting inspector as fallback — GAPS DECISION-4) and the derived-finding due
  date (a flat seven days for every severity, so B2.8 is closed; severity still
  comes from the question's own severity, and the finding's code is `FND-nnn`).
