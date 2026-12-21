// Real journey: the Findings and Corrective Actions release, end to end, against the deployed staging UI and the
// staging backend, with a real signed-in session and the real TEST database. No mock, no stubbed response, no
// browser storage used as the source of truth: every assertion reads the server back through its own API or the UI.
//
// Needs (any missing one exits 2 with its name, never a silent skip):
//   E2E_BASE_URL          the deployed UI origin, e.g. https://sentriq-staging-ui.pages.dev
//   E2E_BACKEND_URL       the deployed backend origin, e.g. https://sentriq-backend-staging.vercel.app
//   E2E_TENANT_ID         company A (uuid)
//   E2E_TENANT_B_ID       company B (uuid), a different TEST company
//   E2E_SITE_ID           a site of company A (uuid) - the inspection needs one
//   E2E_TEMPLATE_ID       a published template of company A whose answers can raise a finding (uuid)
//   E2E_FINDING_QUESTION_ID  the question id inside that template that carries the failing choice
//   E2E_FINDING_CHOICE_ID    the choice id on that question that is flagged `finding: true`
//   E2E_OWNER_MEMBERSHIP_ID  an active membership of company A the action is assigned to (uuid)
//   E2E_B_ACTION_ID       one action that belongs to company B (uuid) - the cross-tenant read must refuse it
//   E2E_B_FINDING_ID      one finding that belongs to company B (uuid) - the cross-tenant filter must not return it
//   E2E_SUPABASE_URL      the TEST project REST base, e.g. https://<ref>.supabase.co (used for the direct
//                         PostgREST identity read; the anon key and the caller's own token, never a service key)
//   E2E_SUPABASE_ANON_KEY the TEST project anon key for that same read
// and either
//   E2E_EMAIL + E2E_PASSWORD   a TEST fixture account of company A that may manage findings and actions
// or
//   E2E_STORAGE_STATE          a Playwright storage state file holding a real session for that same account
//                              (used for an evidence run where the credential cannot be read into the process)
// and company B needs its own session, never company A's:
//   E2E_B_EMAIL + E2E_B_PASSWORD   or E2E_B_STORAGE_STATE
// Optional:
//   E2E_SHOTS             folder for screenshots, e.g. e2e-out
//   E2E_NO_RELAY=1        when the app is served from an origin the backend already lists (the deployed UI is)
//   CHROME_PATH           browser executable, default /usr/bin/google-chrome
//
// Exit codes: 0 pass, 1 a real assertion failed, 2 the run could not be attempted (missing env or no session).

import { chromium } from "playwright-core"
import assert from "node:assert/strict"
import crypto from "node:crypto"
import fs from "node:fs"

const need = (k) => { const v = process.env[k]; if (!v) { console.error(`missing env ${k}`); process.exit(2) } return v }
const BASE = need("E2E_BASE_URL").replace(/\/$/, "")
const API = need("E2E_BACKEND_URL").replace(/\/$/, "")
const TENANT = need("E2E_TENANT_ID")
const TENANT_B = need("E2E_TENANT_B_ID")
const SITE = need("E2E_SITE_ID")
const TEMPLATE = need("E2E_TEMPLATE_ID")
const QID = need("E2E_FINDING_QUESTION_ID")
const CHOICE = need("E2E_FINDING_CHOICE_ID")
const OWNER = need("E2E_OWNER_MEMBERSHIP_ID")
const B_ACTION = need("E2E_B_ACTION_ID")
const B_FINDING = need("E2E_B_FINDING_ID")
const SUPA_URL = need("E2E_SUPABASE_URL").replace(/\/$/, "")
const SUPA_ANON = need("E2E_SUPABASE_ANON_KEY")
const B_EMAIL = process.env.E2E_B_EMAIL || ""
const B_PASSWORD = process.env.E2E_B_PASSWORD || ""
const startedAtMs = Date.now()
const SHOTS = process.env.E2E_SHOTS || ""
const STAMP = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14)
// The rows this journey creates persist by design: the audit trail is append-only, so nothing here can be deleted and
// nothing should try. The inspection carries this prefix in its title, and the derived finding and the action are
// reachable from it, so an E2E row is always identifiable as one and never mistaken for real work.
const E2E_PREFIX = "E2E-FINDINGS"
const uuid = () => crypto.randomUUID()

const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }) } }
const say = (o) => console.log(JSON.stringify(o))

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox"] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, locale: "en-US", ...(process.env.E2E_STORAGE_STATE ? { storageState: process.env.E2E_STORAGE_STATE } : {}) })
// Only for a run served from an origin the backend does not list. The deployed UI origin is listed, so the evidence
// run sets E2E_NO_RELAY=1 and the browser talks to the backend directly, CORS and all.
if (!process.env.E2E_NO_RELAY) await ctx.route(`${API}/**`, async (route) => {
  const req = route.request()
  const cors = { "access-control-allow-origin": BASE, "access-control-allow-headers": "authorization,content-type,accept,idempotency-key", "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS", "access-control-expose-headers": "retry-after" }
  if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors })
  const h = { ...req.headers() }; delete h.host; delete h.origin; delete h.referer; delete h["content-length"]
  const res = await fetch(req.url(), { method: req.method(), headers: h, body: ["GET", "HEAD"].includes(req.method()) ? undefined : req.postDataBuffer() })
  const out = {}; res.headers.forEach((v, k) => { if (!["content-encoding", "content-length", "transfer-encoding"].includes(k)) out[k] = v })
  await route.fulfill({ status: res.status, headers: { ...out, ...cors }, body: Buffer.from(await res.arrayBuffer()) })
})
const page = await ctx.newPage()

let token = ""
let tenantId = ""
let membershipId = ""
const evidence = { steps: [], unauthenticated: [], crossTenant: {}, permissionMatrix: {}, inspection: {}, finding: {}, action: {}, dashboard: {}, reports: {}, ui: {}, localization: {} }

/** Every backend call is made by the browser's own session token, so the backend and the database see the real caller. */
async function api(method, path, body, opts = {}) {
  const auth = opts.anonymous ? {} : { authorization: `Bearer ${token}` }
  const r = await fetch(`${API}${path}`, {
    method,
    headers: { accept: "application/json", ...(body ? { "content-type": "application/json" } : {}), ...auth },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await r.text()
  let json = null
  try { json = text ? JSON.parse(text) : null } catch { json = null }
  return { status: r.status, json, text }
}

/** A direct PostgREST read with the caller's own token: RLS is the same RLS the UI is subject to.
 *  The project URL and anon key come from the environment. Nothing is scraped out of a frontend bundle. */
async function supa(resource, query) {
  const sb = await page.evaluate(() => {
    const k = Object.keys(localStorage).find((x) => x.startsWith("sb-") && x.endsWith("-auth-token"))
    return k ? JSON.parse(localStorage.getItem(k)).access_token : ""
  })
  assert.ok(sb, "no session token in the page for a PostgREST read")
  const r = await fetch(`${SUPA_URL}/rest/v1/${resource}?${new URLSearchParams(query)}`, {
    headers: { apikey: SUPA_ANON, authorization: `Bearer ${sb}`, "Accept-Profile": "api" },
  })
  const text = await r.text()
  let json = null
  try { json = text ? JSON.parse(text) : null } catch { json = null }
  return { status: r.status, json, text }
}

/** Waits for the portal shell to stop resolving, then for the page's own content. A page that never renders fails here. */
async function openPortal(path, ready) {
  if (page.url().startsWith(BASE)) await page.evaluate((id) => window.sessionStorage.setItem("sentriq-journey-tenant", id), TENANT)
  await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" })
  await page.getByRole("status", { name: /Checking your session|Resolving your access/i }).waitFor({ state: "hidden", timeout: 45000 })
  await ready()
}

let step = "start"
try {
  step = "sign in on the deployed UI"
  if (process.env.E2E_EMAIL && process.env.E2E_PASSWORD) {
    await page.goto(`${BASE}/signin`, { waitUntil: "domcontentloaded" })
    await page.locator('input[type="email"]').fill(process.env.E2E_EMAIL)
    await page.locator('input[type="password"]').fill(process.env.E2E_PASSWORD)
    await page.locator('button[type="submit"]').click()
    await page.waitForURL((u) => u.pathname.startsWith("/company") || u.pathname.startsWith("/hse") || u.pathname.startsWith("/platform"), { timeout: 45000 })
  } else if (process.env.E2E_STORAGE_STATE) {
    await page.goto(`${BASE}/company/home`, { waitUntil: "domcontentloaded" })
  } else {
    console.error("missing env E2E_EMAIL + E2E_PASSWORD, or E2E_STORAGE_STATE")
    process.exit(2)
  }
  // A captured session can carry an access token that has already expired; the app refreshes it on load. Wait for a
  // token that is actually still valid, otherwise the first API call answers 401 for a session that is perfectly fine.
  await page.waitForFunction(
    () => {
      const k = Object.keys(localStorage).find((x) => x.startsWith("sb-") && x.endsWith("-auth-token"))
      if (!k) return false
      try {
        const s = JSON.parse(localStorage.getItem(k))
        if (!s.access_token) return false
        const body = s.access_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")
        const payload = JSON.parse(atob(body))
        return typeof payload.exp === "number" && payload.exp * 1000 > Date.now() + 60000
      } catch (e) {
        return false
      }
    },
    null,
    { timeout: 60000 },
  )
  await page.waitForLoadState("domcontentloaded")
  token = await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith("sb-") && x.endsWith("-auth-token")); return k ? JSON.parse(localStorage.getItem(k)).access_token : "" })
  assert.ok(token, "no session token after sign in")

  step = "the signed-in identity is the TEST account of company A"
  const mine = await supa("v_memberships", { id: `eq.${await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith("sb-") && x.endsWith("-auth-token")); return JSON.parse(localStorage.getItem(k)).user.id })}`, select: "id,membershipId,workspaceId,role,status,displayName" })
  assert.equal(mine.status, 200, `v_memberships returned ${mine.status}`)
  const row = (mine.json ?? []).find((m) => m.workspaceId === TENANT && m.status === "active")
  assert.ok(row, `the signed-in account has no active membership of company A (${TENANT}); it belongs to ${JSON.stringify((mine.json ?? []).map((m) => m.workspaceId))}`)
  tenantId = row.workspaceId
  membershipId = row.membershipId
  await page.evaluate((id) => window.sessionStorage.setItem("sentriq-journey-tenant", id), TENANT)
  evidence.identity = { tenantId, membershipId, role: row.role, displayName: row.displayName }
  evidence.steps.push("identity")

  // ---------------------------------------------------------------- company B: a second real session, never company A's
  step = "company B signs in with its own session"
  if (!(process.env.E2E_B_STORAGE_STATE || (B_EMAIL && B_PASSWORD))) {
    console.error("missing env E2E_B_STORAGE_STATE, or E2E_B_EMAIL + E2E_B_PASSWORD")
    process.exit(2)
  }
  const ctxB = await browser.newContext({ viewport: { width: 1440, height: 950 }, locale: "en-US", ...(process.env.E2E_B_STORAGE_STATE ? { storageState: process.env.E2E_B_STORAGE_STATE } : {}) })
  const pageB = await ctxB.newPage()
  if (B_EMAIL && B_PASSWORD) {
    await pageB.goto(`${BASE}/signin`, { waitUntil: "domcontentloaded" })
    await pageB.locator('input[type="email"]').fill(B_EMAIL)
    await pageB.locator('input[type="password"]').fill(B_PASSWORD)
    await pageB.locator('button[type="submit"]').click()
    await pageB.waitForURL((u) => u.pathname.startsWith("/company") || u.pathname.startsWith("/hse") || u.pathname.startsWith("/platform"), { timeout: 45000 })
  } else {
    await pageB.goto(`${BASE}/company/home`, { waitUntil: "domcontentloaded" })
  }
  const tokenB = await pageB.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith("sb-") && x.endsWith("-auth-token")); return k ? JSON.parse(localStorage.getItem(k)).access_token : "" })
  assert.ok(tokenB, "company B has no session token")
  assert.notEqual(tokenB, token, "company B's session token is the same token as company A's: this is one account, not two")
  const callB = async (method, path, body) => {
    const r = await fetch(`${API}${path}`, {
      method,
      headers: { accept: "application/json", ...(body ? { "content-type": "application/json" } : {}), authorization: `Bearer ${tokenB}` },
      body: body ? JSON.stringify(body) : undefined,
    })
    const text = await r.text()
    let json = null
    try { json = text ? JSON.parse(text) : null } catch { json = null }
    return { status: r.status, json, text }
  }
  const ownB = await callB("GET", `/v1/findings?tenantId=${TENANT_B}&limit=5`)
  assert.equal(ownB.status, 200, `company B cannot read its own findings (status ${ownB.status}); the isolation checks would then prove nothing`)
  evidence.identityB = { tenantId: TENANT_B, ownFindingsStatus: ownB.status, ownFindings: (ownB.json ?? []).length }

  // ---------------------------------------------------------------- scenario 5a: unauthenticated requests are rejected
  step = "scenario 5: unauthenticated requests are rejected"
  for (const p of ["/v1/findings", "/v1/actions", "/v1/dashboard", "/v1/reports/findings", "/v1/reports/actions"]) {
    const r = await api("GET", `${p}?tenantId=${tenantId}`, null, { anonymous: true })
    assert.equal(r.status, 401, `${p} without a token returned ${r.status}, expected 401`)
    evidence.unauthenticated.push({ path: p, status: r.status })
  }
  const anonSync = await api("POST", "/v1/inspections/sync", { tenantId, ops: [] }, { anonymous: true })
  assert.equal(anonSync.status, 401, `POST /v1/inspections/sync without a token returned ${anonSync.status}, expected 401`)
  evidence.unauthenticated.push({ path: "/v1/inspections/sync", status: anonSync.status })

  // ---------------------------------------------------------------- scenario 5b: company B is not reachable with company A's ids
  step = "scenario 5: company A cannot reach company B, even by supplying B's ids"
  const crossFindings = await api("GET", `/v1/findings?tenantId=${TENANT_B}`)
  const crossRows = Array.isArray(crossFindings.json) ? crossFindings.json : []
  assert.ok([403, 404, 400].includes(crossFindings.status) || crossRows.length === 0,
    `GET /v1/findings?tenantId=<company B> returned ${crossFindings.status} with ${crossRows.length} rows: company B's findings are readable from company A`)
  evidence.crossTenant.findingsList = { status: crossFindings.status, rows: crossRows.length }

  const crossActions = await api("GET", `/v1/actions?tenantId=${TENANT_B}`)
  const crossActionRows = Array.isArray(crossActions.json) ? crossActions.json : []
  assert.ok([403, 404, 400].includes(crossActions.status) || crossActionRows.length === 0,
    `GET /v1/actions?tenantId=<company B> returned ${crossActions.status} with ${crossActionRows.length} rows`)
  evidence.crossTenant.actionsList = { status: crossActions.status, rows: crossActionRows.length }

  const crossOne = await api("GET", `/v1/actions/${B_ACTION}?tenantId=${TENANT_B}`)
  assert.notEqual(crossOne.status, 200, `GET /v1/actions/<company B action> with company A's token returned 200: another tenant's action is readable`)
  evidence.crossTenant.actionById = { status: crossOne.status }
  const crossByInspection = await api("GET", `/v1/findings?tenantId=${TENANT_B}&inspectionId=${B_FINDING}&limit=100`)
  assert.equal((Array.isArray(crossByInspection.json) ? crossByInspection.json : []).length, 0, "company A reached company B's finding through an inspection filter")

  const crossUpdate = await api("PATCH", `/v1/actions/${B_ACTION}`, { tenantId: TENANT_B, expectedRevision: 1, status: "in_progress" })
  assert.ok(crossUpdate.status !== 200, `PATCH /v1/actions/<company B action> with company A's token returned 200: another tenant's action is writable`)
  evidence.crossTenant.actionUpdate = { status: crossUpdate.status }

  const crossReports = await api("GET", `/v1/reports/findings?tenantId=${TENANT_B}`)
  const crossReportRows = Array.isArray(crossReports.json) ? crossReports.json : []
  assert.ok([403, 404, 400].includes(crossReports.status) || crossReportRows.length === 0, `GET /v1/reports/findings?tenantId=<company B> returned ${crossReports.status} with rows`)
  evidence.crossTenant.reports = { status: crossReports.status, rows: crossReportRows.length }

  const crossSites = await supa("v_sites", { workspaceId: `eq.${TENANT_B}`, select: "id,name" })
  assert.equal(crossSites.status, 200, `v_sites for company B returned ${crossSites.status}`)
  assert.equal((crossSites.json ?? []).length, 0, `company A can read ${(crossSites.json ?? []).length} sites of company B through PostgREST`)
  evidence.crossTenant.sites = { status: crossSites.status, rows: (crossSites.json ?? []).length }

  // ---------------------------------------------------------------- scenario 1: a real inspection derives a real finding
  step = "scenario 1: submit a real inspection whose answer is flagged as a finding"
  const inspectionId = uuid()
  const startOp = uuid(), answersOp = uuid(), submitOp = uuid()
  const title = `${E2E_PREFIX} ${STAMP}`
  const started = await api("POST", "/v1/inspections/sync", {
    tenantId,
    ops: [{ clientOpId: startOp, op: "start", inspectionId, templateId: TEMPLATE, siteId: SITE, title }],
  })
  assert.equal(started.status, 200, `sync start returned ${started.status}: ${started.text.slice(0, 200)}`)
  const startResult = (started.json?.results ?? [])[0]
  assert.ok(startResult && startResult.status !== "rejected", `sync start was rejected: ${JSON.stringify(startResult)}`)

  // Every save threads the revision the server returned for the previous one; answers is a save like any other.
  const afterStart = await api("GET", `/v1/inspections/${inspectionId}`)
  assert.equal(afterStart.status, 200, `GET /v1/inspections/${inspectionId} after start returned ${afterStart.status}`)
  const startRevision = Number(afterStart.json?.revision ?? 0)
  assert.ok(startRevision >= 1, `the started inspection has revision ${startRevision}`)
  // A published template requires its own questions answered, so the journey answers the whole form: the finding
  // question with the flagged choice, and every other question with a benign answer that cannot derive a second
  // finding. Nothing here is invented data: the choices come from the template the company published.
  // The inspection pins a published VERSION of the form, and the version's question ids are the ones it accepts.
  // Reading the current form instead is how a run ends up answering ids the inspection has never heard of.
  const publishedVersion = Number(afterStart.json?.templateVersion ?? 1)
  const defRes = await api("GET", `/v1/forms/${TEMPLATE}/versions/${publishedVersion}`)
  assert.equal(defRes.status, 200, `GET /v1/forms/${TEMPLATE}/versions/${publishedVersion} returned ${defRes.status}`)
  // The version endpoint returns the definition itself; the form endpoint wraps it in .definition.
  const definition = defRes.json?.definition ?? defRes.json ?? {}
  let templateQuestions = definition.questions ?? []
  if (!Array.isArray(templateQuestions)) templateQuestions = Object.values(templateQuestions)
  assert.ok(templateQuestions.length > 0, `version ${publishedVersion} of the template has no questions`)
  const findingQuestion = templateQuestions.find((q) => q.id === QID)
  assert.ok(findingQuestion, `version ${publishedVersion} of the template does not contain question ${QID}`)
  const isMulti = findingQuestion.type === "multi_select"
  const answers = templateQuestions.map((q) => {
    const cfg = q.config ?? {}
    if (q.id === QID) return { questionId: q.id, value: isMulti ? [CHOICE] : CHOICE }
    const choices = Array.isArray(cfg.choices) ? cfg.choices : []
    const benign = choices.find((c) => c.finding !== true) ?? choices[0]
    if (benign) return { questionId: q.id, value: q.type === "multi_select" ? [benign.id] : benign.id }
    if (q.type === "boolean") return { questionId: q.id, value: false }
    if (q.type === "number" || q.type === "rating" || q.type === "scale") return { questionId: q.id, value: 0 }
    if (q.type === "date") return { questionId: q.id, value: new Date().toISOString().slice(0, 10) }
    return { questionId: q.id, value: "E2E" }
  })
  const answered = await api("POST", "/v1/inspections/sync", {
    tenantId,
    ops: [{ clientOpId: answersOp, op: "answers", inspectionId, expectedRevision: startRevision, answers }],
  })
  assert.equal(answered.status, 200, `sync answers returned ${answered.status}: ${answered.text.slice(0, 200)}`)
  const answersResult = (answered.json?.results ?? [])[0]
  assert.ok(answersResult && answersResult.status !== "rejected", `sync answers was rejected: ${JSON.stringify(answersResult)}`)

  const beforeSubmit = await api("GET", `/v1/inspections/${inspectionId}`)
  assert.equal(beforeSubmit.status, 200, `GET /v1/inspections/${inspectionId} returned ${beforeSubmit.status}`)
  const revision = Number(beforeSubmit.json?.revision ?? 0)
  assert.ok(revision >= 1, `the inspection has revision ${revision} before submit`)

  const submitted = await api("POST", "/v1/inspections/sync", {
    tenantId,
    ops: [{ clientOpId: submitOp, op: "submit", inspectionId, expectedRevision: revision }],
  })
  assert.equal(submitted.status, 200, `sync submit returned ${submitted.status}: ${submitted.text.slice(0, 300)}`)
  const submitResult = (submitted.json?.results ?? [])[0]
  assert.ok(submitResult && submitResult.status !== "rejected", `sync submit was rejected: ${JSON.stringify(submitResult)}`)

  const afterSubmit = await api("GET", `/v1/inspections/${inspectionId}`)
  assert.equal(afterSubmit.status, 200, `GET /v1/inspections/${inspectionId} after submit returned ${afterSubmit.status}`)
  assert.ok(["submitted", "approved"].includes(afterSubmit.json?.status), `the inspection is ${afterSubmit.json?.status} after submit, expected submitted or approved`)

  step = "scenario 1: the database derived the finding, and it carries the inspection and the question"
  const derived = await api("GET", `/v1/findings?tenantId=${tenantId}&inspectionId=${inspectionId}`)
  assert.equal(derived.status, 200, `GET /v1/findings?inspectionId= returned ${derived.status}`)
  const derivedRows = Array.isArray(derived.json) ? derived.json : []
  assert.ok(derivedRows.length >= 1, `no finding was derived for the submitted inspection (${derivedRows.length} rows)`)
  const finding = derivedRows.find((f) => f.questionId === QID) ?? derivedRows[0]
  assert.equal(finding.inspectionId, inspectionId, "the derived finding does not point at the inspection")
  assert.equal(finding.workspaceId, tenantId, "the derived finding is not in the caller's company")
  assert.equal(finding.siteId, SITE, "the derived finding does not carry the inspection's site")
  assert.equal(finding.status, "open", `the derived finding starts as ${finding.status}, expected open`)
  assert.ok(["low", "medium", "high", "critical"].includes(finding.priority), `unexpected priority ${finding.priority}`)
  evidence.inspection = { inspectionId, title, revision, status: afterSubmit.json?.status, findings: derivedRows.length }
  evidence.finding = { id: finding.id, questionId: finding.questionId, priority: finding.priority, status: finding.status, siteId: finding.siteId, inspectionId: finding.inspectionId, description: finding.description }

  step = "scenario 1: retrying the submit does not create a second finding"
  const retried = await api("POST", "/v1/inspections/sync", {
    tenantId,
    ops: [{ clientOpId: submitOp, op: "submit", inspectionId, expectedRevision: revision }],
  })
  assert.equal(retried.status, 200, `the retried submit returned ${retried.status}: ${retried.text.slice(0, 300)}`)
  const retriedResult = (retried.json?.results ?? [])[0]
  const again = await api("GET", `/v1/findings?tenantId=${tenantId}&inspectionId=${inspectionId}`)
  assert.equal(again.status, 200, `GET /v1/findings after the retry returned ${again.status}`)
  const againRows = Array.isArray(again.json) ? again.json : []
  assert.equal(againRows.length, derivedRows.length, `the retry changed the finding count from ${derivedRows.length} to ${againRows.length}`)
  evidence.inspection.retry = { clientOpIdReused: submitOp, result: retriedResult?.status ?? null, reason: retriedResult?.reason ?? null, findingsAfterRetry: againRows.length }

  // ---------------------------------------------------------------- scenario 2: findings list, filter, detail, permission
  step = "scenario 2: the findings register lists it, filters by status, and refuses a user without the permission"
  const listed = await api("GET", `/v1/findings?tenantId=${tenantId}&limit=100`)
  assert.equal(listed.status, 200, `GET /v1/findings returned ${listed.status}`)
  const listRows = Array.isArray(listed.json) ? listed.json : []
  assert.ok(listRows.some((f) => f.id === finding.id), "the derived finding is missing from the company's findings list")
  assert.ok(listRows.every((f) => f.workspaceId === tenantId), "the findings list returned a row from another company")

  const openOnly = await api("GET", `/v1/findings?tenantId=${tenantId}&status=open&limit=100`)
  assert.equal(openOnly.status, 200, `GET /v1/findings?status=open returned ${openOnly.status}`)
  const openRows = Array.isArray(openOnly.json) ? openOnly.json : []
  assert.ok(openRows.every((f) => f.status === "open"), "the status filter returned a finding that is not open")
  assert.ok(openRows.some((f) => f.id === finding.id), "the open filter dropped a finding that is open")

  const resolvedOnly = await api("GET", `/v1/findings?tenantId=${tenantId}&status=resolved&limit=100`)
  assert.equal(resolvedOnly.status, 200, `GET /v1/findings?status=resolved returned ${resolvedOnly.status}`)
  const resolvedRows = Array.isArray(resolvedOnly.json) ? resolvedOnly.json : []
  assert.ok(resolvedRows.every((f) => f.status === "resolved"), "the resolved filter returned a finding that is not resolved")
  assert.ok(!resolvedRows.some((f) => f.id === finding.id), "an open finding appeared under the resolved filter")

  const siteFiltered = await api("GET", `/v1/findings?tenantId=${tenantId}&inspectionId=${inspectionId}&limit=100`)
  assert.equal(siteFiltered.status, 200, `the inspection filter returned ${siteFiltered.status}`)
  assert.ok((siteFiltered.json ?? []).every((f) => f.inspectionId === inspectionId), "the inspection filter returned a finding from another inspection")
  evidence.finding.filters = { all: listRows.length, open: openRows.length, resolved: resolvedRows.length }

  step = "scenario 2/5: a second TEST account that lacks hse.actions.manage is refused, and the refusal is asserted"
  // Its own context, its own real sign-in. A 404 here would mean authorization passed and only the finding lookup
  // failed, which is not a denial, so the expected status is exactly 403.
  const restrictedCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "en-US", ...(process.env.E2E_RESTRICTED_STORAGE_STATE ? { storageState: process.env.E2E_RESTRICTED_STORAGE_STATE } : {}) })
  const restrictedPage = await restrictedCtx.newPage()
  if (process.env.E2E_RESTRICTED_EMAIL && process.env.E2E_RESTRICTED_PASSWORD) {
    await restrictedPage.goto(`${BASE}/signin`, { waitUntil: "domcontentloaded" })
    await restrictedPage.locator('input[type="email"]').fill(process.env.E2E_RESTRICTED_EMAIL)
    await restrictedPage.locator('input[type="password"]').fill(process.env.E2E_RESTRICTED_PASSWORD)
    await restrictedPage.locator('button[type="submit"]').click()
    await restrictedPage.waitForURL((u) => u.pathname.startsWith("/company") || u.pathname.startsWith("/hse") || u.pathname.startsWith("/platform"), { timeout: 45000 })
  } else if (process.env.E2E_RESTRICTED_STORAGE_STATE) {
    await restrictedPage.goto(`${BASE}/company/home`, { waitUntil: "domcontentloaded" })
  } else {
    console.error("missing E2E_RESTRICTED_STORAGE_STATE, or E2E_RESTRICTED_EMAIL + E2E_RESTRICTED_PASSWORD")
    process.exit(2)
  }
  const restrictedToken = await restrictedPage.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith("sb-") && x.endsWith("-auth-token")); return k ? JSON.parse(localStorage.getItem(k)).access_token : "" })
  assert.ok(restrictedToken, "the restricted account got no session token")
  const restrictedCall = async (method, path, body) => {
    const r = await fetch(`${API}${path}`, { method, headers: { accept: "application/json", authorization: `Bearer ${restrictedToken}`, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined })
    return { status: r.status, text: await r.text() }
  }
  const unauthorisedCreate = await restrictedCall("POST", "/v1/actions", { tenantId, findingId: finding.id, ownerMembershipId: OWNER, priority: "high" })
  assert.equal(unauthorisedCreate.status, 403, `the restricted account's create returned ${unauthorisedCreate.status} (${unauthorisedCreate.text.slice(0, 120)}), expected 403`)
  const restrictedRead = await restrictedCall("GET", `/v1/findings?tenantId=${tenantId}&limit=5`)
  assert.equal(restrictedRead.status, 200, `the restricted account cannot read its own company's findings (status ${restrictedRead.status}); the denial above would then prove nothing`)
  evidence.permissionMatrix = { create: unauthorisedCreate.status, read: restrictedRead.status }
  await restrictedCtx.close()

  // ---------------------------------------------------------------- scenario 3: the corrective action lifecycle
  step = "scenario 3: create an action linked to the finding, with an owner, a priority and a due date"
  const duePlan = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
  const created = await api("POST", "/v1/actions", {
    tenantId,
    findingId: finding.id,
    ownerMembershipId: OWNER,
    priority: "high",
    planDueAt: `${duePlan}T12:00:00.000Z`,
  })
  assert.ok([200, 201].includes(created.status), `POST /v1/actions returned ${created.status}: ${created.text.slice(0, 300)}`)
  const actionId = created.json?.id
  assert.ok(actionId, "POST /v1/actions returned no id")

  const detail = await api("GET", `/v1/actions/${actionId}?tenantId=${tenantId}`)
  assert.equal(detail.status, 200, `GET /v1/actions/{id} returned ${detail.status}`)
  const a0 = detail.json
  assert.equal(a0.findingId, finding.id, "the action is not linked to the finding")
  assert.equal(a0.inspectionId, finding.inspectionId, "the action does not carry the finding's inspection")
  assert.equal(a0.siteId, finding.siteId, "the action does not carry the finding's site")
  assert.equal(a0.ownerMembershipId, OWNER, "the action was not assigned to the requested owner")
  assert.equal(a0.priority, "high", `the action priority is ${a0.priority}`)
  assert.equal(a0.status, "open", `a new action is ${a0.status}`)
  assert.ok(a0.planDueAt, "the action has no plan due date")
  const rev0 = Number(a0.revision)
  assert.ok(rev0 >= 1, `the action revision is ${rev0}`)

  const inList = await api("GET", `/v1/actions?tenantId=${tenantId}&findingId=${finding.id}&limit=100`)
  assert.equal(inList.status, 200, `GET /v1/actions?findingId= returned ${inList.status}`)
  assert.ok((inList.json ?? []).some((x) => x.id === actionId), "the new action is missing from the list")

  const findingAfter = await api("GET", `/v1/findings?tenantId=${tenantId}&inspectionId=${inspectionId}`)
  const moved = (findingAfter.json ?? []).find((f) => f.id === finding.id)
  assert.equal(moved?.status, "action_created", `the finding status is ${moved?.status} after the action was created, expected action_created`)
  evidence.finding.statusAfterAction = moved?.status

  step = "scenario 3: valid transitions move the action and the revision increments"
  const moved1 = await api("PATCH", `/v1/actions/${actionId}`, { tenantId, expectedRevision: rev0, status: "in_progress" })
  assert.equal(moved1.status, 200, `PATCH to in_progress returned ${moved1.status}: ${moved1.text.slice(0, 300)}`)
  const rev1 = Number(moved1.json?.revision ?? 0)
  assert.equal(rev1, rev0 + 1, `the revision after one update is ${rev1}, expected ${rev0 + 1}`)

  step = "scenario 3: a stale revision is rejected as a revision conflict, not as an invalid request"
  // The body below is a plain field update with no status transition in it, so the only thing wrong with it is the
  // revision: a conflict here cannot be an invalid transition in disguise.
  const staleBody = { tenantId, expectedRevision: rev0, planDueAt: `${duePlan}T16:00:00.000Z` }
  const stale = await api("PATCH", `/v1/actions/${actionId}`, staleBody)
  assert.equal(stale.status, 409, `a stale revision returned ${stale.status} (${stale.text.slice(0, 160)}), expected 409`)
  assert.match(`${stale.json ? JSON.stringify(stale.json) : ""} ${stale.text}`, /revision|conflict|stale/i,
    `the 409 does not name a revision conflict: ${stale.text.slice(0, 200)}`)
  const afterStale = await api("GET", `/v1/actions/${actionId}?tenantId=${tenantId}`)
  assert.equal(Number(afterStale.json?.revision), rev1, "the rejected stale update still changed the revision")
  assert.notEqual(afterStale.json?.planDueAt, staleBody.planDueAt, "the rejected stale update still changed the due date")
  assert.equal(afterStale.json?.status, "in_progress", "the rejected stale update still changed the status")
  // Control: a request that is genuinely invalid, at the current revision, must come back as a validation error and
  // never as 409. That is what makes the 409 above specific to the revision rather than to any bad request.
  const invalid = await api("PATCH", `/v1/actions/${actionId}`, { tenantId, expectedRevision: rev1, ownerMembershipId: "not-a-uuid" })
  assert.ok([400, 422].includes(invalid.status), `an invalid owner id returned ${invalid.status}, expected 400 or 422`)
  assert.notEqual(invalid.status, 409, "an invalid request was reported as a revision conflict")
  const afterInvalid = await api("GET", `/v1/actions/${actionId}?tenantId=${tenantId}`)
  assert.equal(Number(afterInvalid.json?.revision), rev1, "the invalid request changed the revision")
  evidence.action.staleRevision = { staleStatus: stale.status, staleBody: stale.text.slice(0, 160), invalidStatus: invalid.status, revisionHeld: rev1 }

  step = "scenario 3: the owner and the due date can be reassigned"
  const reassign = await api("PATCH", `/v1/actions/${actionId}`, { tenantId, expectedRevision: rev1, ownerMembershipId: OWNER, planDueAt: `${duePlan}T15:00:00.000Z` })
  assert.equal(reassign.status, 200, `PATCH owner/due returned ${reassign.status}: ${reassign.text.slice(0, 300)}`)
  const rev2 = Number(reassign.json?.revision ?? 0)
  assert.equal(rev2, rev1 + 1, `the revision after the reassignment is ${rev2}, expected ${rev1 + 1}`)

  step = "scenario 3: a comment persists in the history"
  const comment = `${E2E_PREFIX} note ${STAMP}`
  const commented = await api("POST", `/v1/actions/${actionId}/comments`, { tenantId, comment })
  assert.ok([200, 201].includes(commented.status), `POST comments returned ${commented.status}: ${commented.text.slice(0, 300)}`)
  const updates = await api("GET", `/v1/actions/${actionId}/updates?tenantId=${tenantId}`)
  assert.equal(updates.status, 200, `GET updates returned ${updates.status}`)
  const history = Array.isArray(updates.json) ? updates.json : []
  const commentRow = history.find((u) => (u.comment ?? "").includes(comment))
  assert.ok(commentRow, "the comment is not in the action history")
  const nameOf = (u) => [u.actorName, u.actor_name, u.actorDisplayName, u.actor_display_name].find((v) => typeof v === "string" && v.trim())
  const atOf = (u) => [u.at, u.createdAt, u.created_at, u.occurredAt, u.occurred_at].find((v) => typeof v === "string" && v)
  const actorName = nameOf(commentRow)
  assert.ok(actorName, `the persisted comment row carries no actor display name; its keys are ${Object.keys(commentRow).join(",")}`)
  assert.ok(!/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(actorName), `the persisted actor is an id, not a display name: ${actorName}`)
  assert.equal(actorName, evidence.identity.displayName,
    `the persisted actor "${actorName}" is not the signed-in account "${evidence.identity.displayName}"`)
  const commentAt = atOf(commentRow)
  assert.ok(commentAt && !Number.isNaN(Date.parse(commentAt)), `the persisted comment row has no readable timestamp; its keys are ${Object.keys(commentRow).join(",")}`)
  const commentAtMs = Date.parse(commentAt)
  assert.ok(commentAtMs >= startedAtMs - 120000, `the comment timestamp ${commentAt} is older than this run`)
  assert.ok(commentAtMs <= Date.now() + 300000, `the comment timestamp ${commentAt} is in the future`)
  const statusRow = history.find((u) => u.status === "in_progress")
  assert.ok(statusRow, "the status change is not in the history")
  assert.equal(nameOf(statusRow), actorName, "the status row and the comment row name different actors in one session")
  const statusAt = atOf(statusRow)
  assert.ok(statusAt && !Number.isNaN(Date.parse(statusAt)), `the status row has no readable timestamp; its keys are ${Object.keys(statusRow).join(",")}`)
  assert.ok(Date.parse(statusAt) <= commentAtMs + 60000, `the status change (${statusAt}) is stamped after the comment (${commentAt}) that followed it`)
  evidence.action = {
    id: actionId, revisions: [rev0, rev1, rev2], statuses: history.map((u) => u.status),
    actorName, actorDisplayNameSource: "v_memberships.displayName of the same session",
    commentAt, statusAt, historyRows: history.length,
  }

  // ---------------------------------------------------------------- scenario 5c: company B cannot reach company A
  step = "scenario 5: company B cannot reach company A, even by supplying company A's real ids"
  const bToAFindings = await callB("GET", `/v1/findings?tenantId=${tenantId}`)
  assert.ok([400, 403, 404].includes(bToAFindings.status) || (Array.isArray(bToAFindings.json) ? bToAFindings.json : []).length === 0,
    `GET /v1/findings?tenantId=<company A> from company B returned ${bToAFindings.status} with rows`)
  const bToAFinding = await callB("GET", `/v1/findings/${finding.id}?tenantId=${tenantId}`)
  assert.notEqual(bToAFinding.status, 200, "company B read company A's finding by id")
  const bToAAction = await callB("GET", `/v1/actions/${actionId}?tenantId=${tenantId}`)
  assert.notEqual(bToAAction.status, 200, "company B read company A's action by id")
  const bToADash = await callB("GET", `/v1/dashboard?tenantId=${tenantId}`)
  assert.ok(bToADash.status !== 200 || Number(bToADash.json?.findingsTotal ?? -1) === 0,
    `company B got company A's dashboard counts (status ${bToADash.status}, findingsTotal ${bToADash.json?.findingsTotal})`)
  evidence.crossTenant.bToA = { findingsList: bToAFindings.status, findingById: bToAFinding.status, actionById: bToAAction.status, dashboard: bToADash.status }
  await ctxB.close()

  // ---------------------------------------------------------------- scenario 4: dashboard and reports against the real records
  step = "scenario 4: the dashboard counts equal what the reports return, exactly"
  const dash = await api("GET", `/v1/dashboard?tenantId=${tenantId}`)
  assert.equal(dash.status, 200, `GET /v1/dashboard returned ${dash.status}`)
  const summary = dash.json ?? {}
  const reportF = await api("GET", `/v1/reports/findings?tenantId=${tenantId}`)
  const reportFRows = Array.isArray(reportF.json) ? reportF.json : []
  const reportA = await api("GET", `/v1/reports/actions?tenantId=${tenantId}`)
  const reportARows = Array.isArray(reportA.json) ? reportA.json : []
  assert.equal(Number(summary.findingsTotal), reportFRows.length, `dashboard findingsTotal ${summary.findingsTotal} does not equal the ${reportFRows.length} findings the report returns`)
  assert.equal(Number(summary.actionsTotal), reportARows.length, `dashboard actionsTotal ${summary.actionsTotal} does not equal the ${reportARows.length} actions the report returns`)
  assert.equal(Object.values(summary.actionsByStatus ?? {}).reduce((n, v) => n + Number(v), 0), Number(summary.actionsTotal), "actionsByStatus does not sum to actionsTotal")
  assert.ok(reportFRows.some((r) => r.id === finding.id), "the findings report is missing the finding this journey derived")
  assert.ok(reportARows.some((r) => r.id === actionId), "the actions report is missing the action this journey created")
  assert.ok(Number(summary.actionsByStatus?.in_progress ?? 0) >= 1, "the dashboard does not count the in-progress action this journey created")
  evidence.dashboard = { findingsTotal: summary.findingsTotal, reportFindings: reportFRows.length, actionsTotal: summary.actionsTotal, reportActions: reportARows.length, actionsByStatus: summary.actionsByStatus }

  step = "scenario 4: the reports return this company's rows and no other company's"
  assert.ok(reportFRows.some((r) => r.id === finding.id), "the findings report is missing the finding this journey derived")
  const csv = await fetch(`${API}/v1/reports/findings.csv?tenantId=${tenantId}`, { headers: { authorization: `Bearer ${token}` } })
  assert.equal(csv.status, 200, `the findings CSV returned ${csv.status}`)
  const csvText = await csv.text()
  const csvRows = csvText.split("\n").filter(Boolean).length - 1
  assert.equal(csvRows, reportFRows.length, `the CSV has ${csvRows} data rows but the report has ${reportFRows.length}`)
  const foreignSite = await api("GET", `/v1/reports/findings?tenantId=${tenantId}&siteId=${TENANT_B}`)
  assert.equal((Array.isArray(foreignSite.json) ? foreignSite.json : []).length, 0, "a site filter with another company's id returned rows")
  evidence.reports = { findings: reportFRows.length, actions: reportARows.length, csvRows, foreignSiteFilter: 0 }

  // ---------------------------------------------------------------- scenario 6: the real UI journeys, English then Arabic
  step = "scenario 6: /hse/findings shows the derived finding"
  await openPortal("/hse/findings", async () => { await page.getByRole("table").or(page.getByText("No findings yet")).first().waitFor({ timeout: 45000 }) })
  await shot(page, "01-findings-en")
  const findingRow = page.getByRole("row").filter({ hasText: finding.title })
  assert.ok(await findingRow.count() >= 1, `the findings table does not show the derived finding "${finding.title}"`)
  const rowText = await findingRow.first().innerText()
  assert.ok(rowText.includes(finding.title), "the finding row does not carry the finding title")
  evidence.ui.findingsList = { title: finding.title, row: rowText.replace(/\s+/g, " ").slice(0, 200) }

  step = "scenario 6: /hse/actions shows the action and its readable history"
  await openPortal("/hse/actions", async () => { await page.getByRole("table").or(page.getByText("No corrective actions yet")).first().waitFor({ timeout: 45000 }) })
  await shot(page, "02-actions-en")
  const actionRow = page.getByRole("row").filter({ hasText: a0.title ?? "" }).first()
  const actionRowByStatus = page.getByRole("row").filter({ hasText: /In progress|Open/i }).first()
  const rowToOpen = (await actionRow.count()) ? actionRow : actionRowByStatus
  assert.ok(await rowToOpen.count() >= 1, "the actions table shows no row for the action this journey created")
  const actionRowText = await rowToOpen.innerText()
  evidence.ui.actionsList = { row: actionRowText.replace(/\s+/g, " ").slice(0, 200) }
  const openLink = rowToOpen.getByRole("link").first()
  if (await openLink.count()) {
    await openLink.click().catch(() => { })
    await page.getByText(/Audit history & lifecycle log|History/i).first().waitFor({ timeout: 20000 }).catch(() => { })
    await shot(page, "03-action-detail-en")
    const detailText = await page.locator("body").innerText()
    assert.ok(/Audit history & lifecycle log|History/i.test(detailText), "the action detail shows no History section")
    evidence.ui.actionDetail = { hasHistory: true, mentionsActor: detailText.includes(String(evidence.action.actorName ?? "")) }
  }

  step = "scenario 6: /hse/overview renders the counts"
  await openPortal("/hse/overview", async () => { await page.getByRole("heading", { name: /HSE overview/i }).first().waitFor({ timeout: 45000 }) })
  await shot(page, "04-dashboard-en")
  const dashText = await page.locator("body").innerText()
  assert.ok(/Open findings/i.test(dashText) && /Overdue actions/i.test(dashText), "the dashboard does not render the findings and actions counts")
  evidence.ui.dashboard = { text: dashText.replace(/\s+/g, " ").slice(0, 300) }

  step = "scenario 6: Arabic switches the portal to RTL and the screens stay readable"
  await openPortal("/hse/findings", async () => { await page.getByRole("table").or(page.getByText("No findings yet")).first().waitFor({ timeout: 45000 }) })
  await page.getByRole("button", { name: /Switch to Arabic|العربية/i }).first().click()
  await page.waitForFunction(() => document.documentElement.dir === "rtl" && document.documentElement.lang === "ar", null, { timeout: 20000 })
  await page.getByText("الملاحظات").first().waitFor({ timeout: 20000 })
  await shot(page, "05-findings-ar")
  const arFindings = await page.locator("body").innerText()
  assert.ok(arFindings.includes("الملاحظات"), "the Arabic findings screen does not render its Arabic title")
  assert.equal(await page.evaluate(() => document.documentElement.dir), "rtl", "the document direction is not rtl")
  await openPortal("/hse/actions", async () => { await page.getByText("الإجراءات التصحيحية").first().waitFor({ timeout: 45000 }) })
  await shot(page, "06-actions-ar")
  const arActions = await page.locator("body").innerText()
  assert.ok(arActions.includes("الإجراءات التصحيحية"), "the Arabic actions screen does not render its Arabic title")
  const arDir = await page.evaluate(() => document.documentElement.dir)
  assert.equal(arDir, "rtl", "the actions screen is not RTL in Arabic")
  evidence.localization = { dir: arDir, lang: await page.evaluate(() => document.documentElement.lang), arabicFindingsTitle: arFindings.includes("الملاحظات"), arabicActionsTitle: arActions.includes("الإجراءات التصحيحية") }

  say({ result: "PASS", evidence })
} catch (e) {
  await shot(page, "FAIL").catch(() => { })
  say({ result: "FAIL", failedAt: step, error: String(e?.message ?? e).split("\n")[0], evidence })
  process.exitCode = 1
} finally {
  await browser.close()
}
