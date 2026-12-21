// Real read-only journey: the Findings and Corrective Actions release on deployed staging, with real signed-in
// sessions for TWO separate TEST companies and a third account that lacks the manage permission. Real UI, real
// backend, real TEST database. It writes nothing.
//
// Every check runs under the session it is about. Nothing here falls back to a single account, and nothing warns and
// carries on: a missing fixture, a refused-then-unproven assertion, or a page that never renders is a failure.
//
// Sessions (each one is a real sign-in; provide credentials or a captured storage state, never both):
//   company A        E2E_EMAIL + E2E_PASSWORD            or E2E_STORAGE_STATE
//   company B        E2E_B_EMAIL + E2E_B_PASSWORD        or E2E_B_STORAGE_STATE
//   restricted       E2E_RESTRICTED_EMAIL + E2E_RESTRICTED_PASSWORD or E2E_RESTRICTED_STORAGE_STATE
//                    an account of company A that does NOT hold hse.actions.manage
//
// Fixtures (all required; the journey fails by name when one is absent, it never skips):
//   E2E_TENANT_ID, E2E_TENANT_B_ID
//   E2E_A_FINDING_ID, E2E_A_ACTION_ID        a real finding and action of company A
//   E2E_B_FINDING_ID, E2E_B_ACTION_ID        a real finding and action of company B
//   E2E_BASE_URL, E2E_BACKEND_URL
//   E2E_SUPABASE_URL, E2E_SUPABASE_ANON_KEY   the TEST project REST base and anon key, used for the direct
//                                             PostgREST reads that prove RLS (never scraped from a bundle)
// Optional: E2E_SHOTS (screenshot folder), CHROME_PATH, E2E_NO_RELAY=1 for the deployed origin.
// Exit codes: 0 pass, 1 a real assertion failed, 2 the run could not be attempted.

import { chromium } from "playwright-core"
import assert from "node:assert/strict"
import fs from "node:fs"

const need = (k) => { const v = process.env[k]; if (!v) { console.error(`missing env ${k}`); process.exit(2) } return v }
const BASE = need("E2E_BASE_URL").replace(/\/$/, "")
const API = need("E2E_BACKEND_URL").replace(/\/$/, "")
const TENANT_A = need("E2E_TENANT_ID")
const TENANT_B = need("E2E_TENANT_B_ID")
const A_FINDING = need("E2E_A_FINDING_ID")
const A_ACTION = need("E2E_A_ACTION_ID")
const B_FINDING = need("E2E_B_FINDING_ID")
const B_ACTION = need("E2E_B_ACTION_ID")
const SUPA_URL = need("E2E_SUPABASE_URL").replace(/\/$/, "")
const SUPA_ANON = need("E2E_SUPABASE_ANON_KEY")
const SHOTS = process.env.E2E_SHOTS || ""
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }) } }
const say = (o) => console.log(JSON.stringify(o))

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox"] })
const evidence = { sessions: {}, unauthenticated: [], isolation: {}, permission: {}, findings: {}, dashboard: {}, reports: {}, ui: {}, localization: {} }

/** One real signed-in session: its own context, its own token, its own page. */
async function openSession(label, stateVar, emailVar, passwordVar, tenantId) {
  const statePath = process.env[stateVar]
  const email = process.env[emailVar], password = process.env[passwordVar]
  if (!statePath && !(email && password)) {
    console.error(`missing ${stateVar}, or ${emailVar} + ${passwordVar}`)
    process.exit(2)
  }
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, locale: "en-US", ...(statePath ? { storageState: statePath } : {}) })
  if (!process.env.E2E_NO_RELAY) await ctx.route(`${API}/**`, async (route) => {
    const req = route.request()
    const cors = { "access-control-allow-origin": BASE, "access-control-allow-headers": "authorization,content-type,accept", "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS", "access-control-expose-headers": "retry-after" }
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors })
    const h = { ...req.headers() }; delete h.host; delete h.origin; delete h.referer; delete h["content-length"]
    const res = await fetch(req.url(), { method: req.method(), headers: h })
    const out = {}; res.headers.forEach((v, k) => { if (!["content-encoding", "content-length", "transfer-encoding"].includes(k)) out[k] = v })
    await route.fulfill({ status: res.status, headers: { ...out, ...cors }, body: Buffer.from(await res.arrayBuffer()) })
  })
  const page = await ctx.newPage()
  if (email && password) {
    await page.goto(`${BASE}/signin`, { waitUntil: "domcontentloaded" })
    await page.locator('input[type="email"]').fill(email)
    await page.locator('input[type="password"]').fill(password)
    await page.locator('button[type="submit"]').click()
    await page.waitForURL((u) => u.pathname.startsWith("/company") || u.pathname.startsWith("/hse") || u.pathname.startsWith("/platform"), { timeout: 45000 })
  } else {
    await page.goto(`${BASE}/company/home`, { waitUntil: "domcontentloaded" })
  }
  // The portal settles its own route after sign-in (the stored language alone can trigger a redirect), so wait for
  // the session to be readable in the page rather than reading it during a navigation.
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
  if (tenantId) await page.evaluate((id) => window.sessionStorage.setItem("sentriq-journey-tenant", id), tenantId)
  const token = await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith("sb-") && x.endsWith("-auth-token")); return k ? JSON.parse(localStorage.getItem(k)).access_token : "" })
  assert.ok(token, `${label}: no session token after opening the portal`)
  const call = async (method, path, body, opts = {}) => {
    const r = await fetch(`${API}${path}`, {
      method,
      headers: { accept: "application/json", ...(body ? { "content-type": "application/json" } : {}), ...(opts.anonymous ? {} : { authorization: `Bearer ${token}` }) },
      body: body ? JSON.stringify(body) : undefined,
    })
    const text = await r.text()
    let json = null
    try { json = text ? JSON.parse(text) : null } catch { json = null }
    return { status: r.status, json, text }
  }
  const supa = async (resource, query) => {
    const tok = await page.evaluate(() => {
      const k = Object.keys(localStorage).find((x) => x.startsWith("sb-") && x.endsWith("-auth-token"))
      return k ? JSON.parse(localStorage.getItem(k)).access_token : ""
    })
    assert.ok(tok, `${label}: no session token for the PostgREST read`)
    const r = await fetch(`${SUPA_URL}/rest/v1/${resource}?${new URLSearchParams(query)}`, {
      headers: { apikey: SUPA_ANON, authorization: `Bearer ${tok}`, "Accept-Profile": "api" },
    })
    return { status: r.status, text: (await r.text()).slice(0, 4000) }
  }
  /** Waits for the portal shell to stop resolving, then for the page's own content. No fixed delay, no swallowed wait. */
  const open = async (path, ready) => {
    if (tenantId && page.url().startsWith(BASE)) await page.evaluate((id) => window.sessionStorage.setItem("sentriq-journey-tenant", id), tenantId)
    await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" })
    await page.getByRole("status", { name: /Checking your session|Resolving your access/i }).waitFor({ state: "hidden", timeout: 45000 })
    await ready()
  }
  return { label, ctx, page, token, call, supa, open }
}

let step = "start"
try {
  step = "open three real sessions: company A, company B, and a restricted account of company A"
  const A = await openSession("company A", "E2E_STORAGE_STATE", "E2E_EMAIL", "E2E_PASSWORD", TENANT_A)
  const B = await openSession("company B", "E2E_B_STORAGE_STATE", "E2E_B_EMAIL", "E2E_B_PASSWORD", TENANT_B)
  const R = await openSession("restricted", "E2E_RESTRICTED_STORAGE_STATE", "E2E_RESTRICTED_EMAIL", "E2E_RESTRICTED_PASSWORD", TENANT_A)
  evidence.sessions = { a: "company A", b: "company B", restricted: "company A without hse.actions.manage" }

  step = "each session really is the company it claims"
  const memA = await A.supa("v_memberships", { select: "workspaceId,status,role", status: "eq.active" })
  assert.equal(memA.status, 200, `company A: v_memberships returned ${memA.status}`)
  assert.ok(JSON.parse(memA.text).some((m) => m.workspaceId === TENANT_A), "company A's session has no active membership of company A")
  const memB = await B.supa("v_memberships", { select: "workspaceId,status,role", status: "eq.active" })
  assert.equal(memB.status, 200, `company B: v_memberships returned ${memB.status}`)
  assert.ok(JSON.parse(memB.text).some((m) => m.workspaceId === TENANT_B), "company B's session has no active membership of company B")
  assert.ok(!JSON.parse(memB.text).some((m) => m.workspaceId === TENANT_A), "company B's session can see company A's membership, which would make the isolation checks meaningless")

  step = "scenario 5: unauthenticated requests are rejected"
  for (const p of ["/v1/findings", "/v1/actions", "/v1/dashboard", "/v1/reports/findings", "/v1/reports/actions"]) {
    const r = await A.call("GET", `${p}?tenantId=${TENANT_A}`, null, { anonymous: true })
    assert.equal(r.status, 401, `${p} without a token returned ${r.status}, expected 401`)
    evidence.unauthenticated.push({ path: p, status: r.status })
  }

  step = "each company can reach its own configured records, so a refusal below means isolation and not a wrong id"
  // Without this, a 404 for a record that never existed would look exactly like a tenant boundary.
  const ownA = await A.call("GET", `/v1/actions/${A_ACTION}?tenantId=${TENANT_A}`)
  assert.equal(ownA.status, 200, `company A cannot read its own configured action (${ownA.status})`)
  const ownB = await B.call("GET", `/v1/actions/${B_ACTION}?tenantId=${TENANT_B}`)
  assert.equal(ownB.status, 200, `company B cannot read its own configured action (${ownB.status})`)
  const ownAList = await A.call("GET", `/v1/findings?tenantId=${TENANT_A}&limit=100`)
  const ownAFinding = (Array.isArray(ownAList.json) ? ownAList.json : []).find((f) => f.id === A_FINDING)
  assert.ok(ownAFinding, "company A cannot see its own configured finding in its own register")
  const ownBList = await B.call("GET", `/v1/findings?tenantId=${TENANT_B}&limit=100`)
  const ownBFinding = (Array.isArray(ownBList.json) ? ownBList.json : []).find((f) => f.id === B_FINDING)
  assert.ok(ownBFinding, "company B cannot see its own configured finding in its own register")
  const aInspection = ownAFinding.inspectionId
  const bInspection = ownBFinding.inspectionId
  assert.ok(aInspection && bInspection, "a configured finding carries no inspection id, so the inspection filter cannot be tested")
  evidence.isolation.precondition = { ownActionA: ownA.status, ownActionB: ownB.status, aInspection: aInspection, bInspection: bInspection }

  step = "scenario 5: company A reaching for company B's real ids"
  const aToBList = await A.call("GET", `/v1/findings?tenantId=${TENANT_B}&limit=100`)
  const aToBRows = Array.isArray(aToBList.json) ? aToBList.json : []
  assert.equal(aToBRows.length, 0, `company A read ${aToBRows.length} findings of company B`)
  const aToBByInspection = await A.call("GET", `/v1/findings?tenantId=${TENANT_B}&inspectionId=${bInspection}&limit=100`)
  const aToBInspectionRows = Array.isArray(aToBByInspection.json) ? aToBByInspection.json : []
  assert.equal(aToBInspectionRows.length, 0, "company A reached company B's finding through an inspection filter")
  const aToBAction = await A.call("GET", `/v1/actions/${B_ACTION}?tenantId=${TENANT_B}`)
  assert.notEqual(aToBAction.status, 200, `company A read company B's action by id (status ${aToBAction.status})`)
  const aToBDash = await A.call("GET", `/v1/dashboard?tenantId=${TENANT_B}`)
  const aToBDashTotal = Number(aToBDash.json?.findingsTotal ?? 0)
  assert.equal(aToBDashTotal, 0, `company A's dashboard request for company B returned findingsTotal ${aToBDashTotal}`)
  const aToBReport = await A.call("GET", `/v1/reports/actions?tenantId=${TENANT_B}`)
  assert.equal((Array.isArray(aToBReport.json) ? aToBReport.json : []).length, 0, "company A's actions report request for company B returned rows")
  const aToBSites = await A.supa("v_sites", { workspaceId: `eq.${TENANT_B}`, select: "id,name" })
  assert.equal(aToBSites.text, "[]", `company A can read company B's sites: ${aToBSites.text.slice(0, 120)}`)
  evidence.isolation.a_to_b = { findings: aToBRows.length, byInspection: aToBInspectionRows.length, actionById: aToBAction.status, dashboard: aToBDashTotal, report: 0, sites: 0 }

  step = "scenario 5: company B reaching for company A's real ids"
  const bToList = await B.call("GET", `/v1/findings?tenantId=${TENANT_A}&limit=100`)
  const bToRows = Array.isArray(bToList.json) ? bToList.json : []
  assert.equal(bToRows.length, 0, `company B read ${bToRows.length} findings of company A`)
  const bToByInspection = await B.call("GET", `/v1/findings?tenantId=${TENANT_A}&inspectionId=${aInspection}&limit=100`)
  const bToInspectionRows = Array.isArray(bToByInspection.json) ? bToByInspection.json : []
  assert.equal(bToInspectionRows.length, 0, "company B reached company A's finding through an inspection filter")
  const bToAction = await B.call("GET", `/v1/actions/${A_ACTION}?tenantId=${TENANT_A}`)
  assert.notEqual(bToAction.status, 200, `company B read company A's action by id (status ${bToAction.status})`)
  const bToDash = await B.call("GET", `/v1/dashboard?tenantId=${TENANT_A}`)
  const bToDashTotal = Number(bToDash.json?.findingsTotal ?? 0)
  assert.equal(bToDashTotal, 0, `company B's dashboard request for company A returned findingsTotal ${bToDashTotal}`)
  const bToSites = await B.supa("v_sites", { workspaceId: `eq.${TENANT_A}`, select: "id,name" })
  assert.equal(bToSites.text, "[]", `company B can read company A's sites: ${bToSites.text.slice(0, 120)}`)
  evidence.isolation.b_to_a = { findings: bToRows.length, byInspection: bToInspectionRows.length, actionById: bToAction.status, dashboard: bToDashTotal, sites: 0 }

  step = "scenario 5: the restricted account is a real session, and the write it must not be able to make is asserted in the write journey"
  // This journey never writes, so it does not send the denied create. The denial itself is asserted once, in
  // findings-actions.journey.mjs, where writes are expected: POST /v1/actions must come back 403 there, and a 404 is a
  // failure. Here the restricted session only has to be real and able to read its own company, which is what makes that
  // denial meaningful rather than an artefact of a broken account.
  const allowedRead = await R.call("GET", `/v1/findings?tenantId=${TENANT_A}&limit=100`)
  assert.equal(allowedRead.status, 200, `the restricted account cannot read its own company's findings (status ${allowedRead.status})`)
  const restrictedDash = await R.call("GET", `/v1/dashboard?tenantId=${TENANT_A}`)
  assert.equal(restrictedDash.status, 200, `the restricted account cannot read its company's dashboard (status ${restrictedDash.status})`)
  evidence.permission = { read: allowedRead.status, dashboard: restrictedDash.status, denialAssertedIn: "tests-e2e/findings-actions.journey.mjs (POST /v1/actions must be 403)" }

  step = "scenario 2: the findings register, its filters, and the tenant scope of every row"
  const list = await A.call("GET", `/v1/findings?tenantId=${TENANT_A}&limit=100`)
  assert.equal(list.status, 200, `GET /v1/findings returned ${list.status}`)
  const rows = Array.isArray(list.json) ? list.json : []
  assert.ok(rows.length > 0, "company A has no findings, so the register assertions have nothing to read")
  assert.ok(rows.every((f) => f.workspaceId === TENANT_A), "the register returned a finding from another company")
  assert.ok(rows.some((f) => f.id === A_FINDING), "the configured E2E_A_FINDING_ID is not in company A's register")
  const open = await A.call("GET", `/v1/findings?tenantId=${TENANT_A}&status=open&limit=100`)
  const openRows = Array.isArray(open.json) ? open.json : []
  assert.ok(openRows.every((f) => f.status === "open"), "the open filter returned a finding that is not open")
  const resolved = await A.call("GET", `/v1/findings?tenantId=${TENANT_A}&status=resolved&limit=100`)
  const resolvedRows = Array.isArray(resolved.json) ? resolved.json : []
  assert.ok(resolvedRows.every((f) => f.status === "resolved"), "the resolved filter returned a finding that is not resolved")
  const one = rows.find((f) => f.id === A_FINDING)
  const byInspection = await A.call("GET", `/v1/findings?tenantId=${TENANT_A}&inspectionId=${one.inspectionId}&limit=100`)
  const byInspectionRows = Array.isArray(byInspection.json) ? byInspection.json : []
  assert.ok(byInspectionRows.some((f) => f.id === A_FINDING), "the inspection filter dropped the configured finding")
  evidence.findings = { total: rows.length, open: openRows.length, resolved: resolvedRows.length, sample: { id: one.id, title: one.title, priority: one.priority, status: one.status, siteId: one.siteId, inspectionId: one.inspectionId }, byInspection: byInspectionRows.length }

  step = "scenario 2: the configured action reads back with its owner, priority, status, revision and history"
  const detail = await A.call("GET", `/v1/actions/${A_ACTION}?tenantId=${TENANT_A}`)
  assert.equal(detail.status, 200, `GET /v1/actions/{id} returned ${detail.status}`)
  assert.equal(detail.json.id, A_ACTION, "the detail returned a different action")
  assert.ok(Number(detail.json.revision) >= 1, "the action has no revision")
  const updates = await A.call("GET", `/v1/actions/${A_ACTION}/updates?tenantId=${TENANT_A}`)
  assert.equal(updates.status, 200, `GET /v1/actions/{id}/updates returned ${updates.status}`)
  const hist = Array.isArray(updates.json) ? updates.json : []
  assert.ok(hist.length >= 1, "the action history is empty")
  assert.ok(hist.every((u) => u.at && !Number.isNaN(Date.parse(u.at))), "a history row has no readable timestamp")
  const actorNames = [...new Set(hist.map((u) => [u.actorName, u.actor_name, u.actorDisplayName, u.actor_display_name].find((v) => typeof v === "string" && v.trim())).filter(Boolean))]
  assert.ok(actorNames.length >= 1, `no persisted history row carries an actor display name; keys were ${Object.keys(hist[0] ?? {}).join(",")}`)
  assert.ok(actorNames.every((n) => !/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(n)), `a persisted history actor is an id, not a display name: ${actorNames.join(", ")}`)
  evidence.action = { id: A_ACTION, status: detail.json.status, revision: detail.json.revision, historyRows: hist.length, actorNames: actorNames.slice(0, 3), timestamps: hist.map((u) => u.at).slice(0, 3) }

  step = "scenario 4: the dashboard and the reports are compared against the records the API returns, not against a guess"
  const dash = await A.call("GET", `/v1/dashboard?tenantId=${TENANT_A}`)
  assert.equal(dash.status, 200, `GET /v1/dashboard returned ${dash.status}`)
  const s = dash.json ?? {}
  const rf = await A.call("GET", `/v1/reports/findings?tenantId=${TENANT_A}`)
  assert.equal(rf.status, 200, `GET /v1/reports/findings returned ${rf.status}`)
  const rfRows = Array.isArray(rf.json) ? rf.json : []
  const ra = await A.call("GET", `/v1/reports/actions?tenantId=${TENANT_A}`)
  assert.equal(ra.status, 200, `GET /v1/reports/actions returned ${ra.status}`)
  const raRows = Array.isArray(ra.json) ? ra.json : []
  // The dashboard counts what the caller may see, under the same confidentiality rules the reports use, so these are
  // equalities, not bounds: a mismatch is a defect in one of the two, not noise.
  assert.equal(Number(s.findingsTotal), rfRows.length, `dashboard findingsTotal ${s.findingsTotal} does not equal the ${rfRows.length} findings the report returns`)
  assert.equal(Number(s.actionsTotal), raRows.length, `dashboard actionsTotal ${s.actionsTotal} does not equal the ${raRows.length} actions the report returns`)
  const sumByStatus = Object.values(s.actionsByStatus ?? {}).reduce((n, v) => n + Number(v), 0)
  assert.equal(sumByStatus, Number(s.actionsTotal), `actionsByStatus sums to ${sumByStatus} but actionsTotal is ${s.actionsTotal}`)
  assert.equal((s.findingsBySite ?? []).reduce((n, r) => n + Number(r.count), 0), Number(s.findingsTotal), "findingsBySite does not sum to findingsTotal")
  assert.ok(rfRows.some((r) => r.id === A_FINDING), "the findings report is missing the configured finding")
  assert.ok(raRows.some((r) => r.id === A_ACTION), "the actions report is missing the configured action")
  const csv = await A.page.evaluate(async ([api, tenant, token]) => {
    const r = await fetch(`${api}/v1/reports/findings.csv?tenantId=${tenant}`, { headers: { authorization: `Bearer ${token}` } })
    return { status: r.status, text: (await r.text()).slice(0, 4000) }
  }, [API, TENANT_A, A.token])
  assert.equal(csv.status, 200, `the findings CSV returned ${csv.status}`)
  const csvRows = csv.text.split("\n").filter(Boolean).length - 1
  assert.equal(csvRows, rfRows.length, `the CSV has ${csvRows} data rows but the report has ${rfRows.length}`)
  const foreign = await A.call("GET", `/v1/reports/findings?tenantId=${TENANT_A}&siteId=${TENANT_B}`)
  assert.equal((Array.isArray(foreign.json) ? foreign.json : []).length, 0, "a site filter carrying another company's id returned rows")
  evidence.dashboard = { findingsTotal: s.findingsTotal, reportFindings: rfRows.length, actionsTotal: s.actionsTotal, reportActions: raRows.length, actionsByStatus: s.actionsByStatus, csvRows }
  evidence.reports = { findings: rfRows.length, actions: raRows.length, csvRows, foreignSiteFilter: 0 }

  step = "scenario 6: the findings register renders the configured finding in English"
  await A.open("/hse/findings", async () => {
    await A.page.getByRole("tablist").first().waitFor({ timeout: 45000 })
    await A.page.getByRole("tab", { name: /^All\b/i }).first().click()
    await A.page.getByRole("table").first().waitFor({ timeout: 45000 })
  })
  await shot(A.page, "01-findings-en")
  const fTable = await A.page.getByRole("table").first().innerText()
  assert.ok(fTable.includes(one.title), `the findings table does not show the finding "${one.title}"`)
  evidence.ui.findings = { rows: await A.page.getByRole("row").count(), sample: fTable.replace(/\s+/g, " ").slice(0, 200) }

  step = "scenario 6: the actions screen renders the configured action and its history"
  await A.open("/hse/actions", async () => { await A.page.getByRole("table").first().waitFor({ timeout: 45000 }) })
  await shot(A.page, "02-actions-en")
  const aText = await A.page.locator("body").innerText()
  assert.ok(aText.includes(detail.json.title ?? ""), `the actions table does not show the action "${detail.json.title}"`)
  const row = A.page.getByRole("row").filter({ hasText: detail.json.title ?? "" }).first()
  await row.getByRole("link").first().click()
  await A.page.getByText(/Audit history & lifecycle log|History/i).first().waitFor({ timeout: 20000 })
  await shot(A.page, "03-action-detail-en")
  const dText = await A.page.locator("body").innerText()
  assert.ok(/Audit history & lifecycle log|History/i.test(dText), "the action detail shows no History section")
  evidence.ui.actionDetail = { hasHistory: true, text: dText.replace(/\s+/g, " ").slice(0, 240) }

  step = "scenario 6: the dashboard renders the same totals the API returned"
  const hseOv = await A.call("GET", `/v1/dashboard/hse-overview?tenantId=${TENANT_A}`)
  assert.equal(hseOv.status, 200, `GET /v1/dashboard/hse-overview returned ${hseOv.status}`)
  const openFindingsStr = String(hseOv.json.findings.open).padStart(2, "0")
  const overdueActionsStr = String(hseOv.json.actions.overdue).padStart(2, "0")
  await A.open("/hse/overview", async () => {
    await A.page.getByRole("heading", { name: /HSE overview/i }).first().waitFor({ timeout: 45000 })
    await A.page.waitForFunction((n) => document.body.innerText.includes(String(n)), openFindingsStr, { timeout: 45000 })
  })
  await shot(A.page, "04-dashboard-en")
  const dText2 = await A.page.locator("body").innerText()
  assert.ok(dText2.includes(openFindingsStr), `the dashboard screen does not show open findings ${openFindingsStr}`)
  assert.ok(dText2.includes(overdueActionsStr), `the dashboard screen does not show overdue actions ${overdueActionsStr}`)
  evidence.ui.dashboard = { showsOpenFindings: true, showsOverdueActions: true }

  step = "scenario 6: Arabic and RTL on the findings and actions screens"
  await A.open("/hse/findings", async () => {
    await A.page.getByRole("tablist").first().waitFor({ timeout: 45000 })
    await A.page.getByRole("tab", { name: /^All\b/i }).first().click()
    await A.page.getByRole("table").first().waitFor({ timeout: 45000 })
  })
  await A.page.getByRole("button", { name: /Switch to Arabic|العربية/i }).first().click()
  await A.page.waitForFunction(() => document.documentElement.dir === "rtl", null, { timeout: 20000 })
  await A.page.getByText("الملاحظات").first().waitFor({ timeout: 20000 })
  await shot(A.page, "05-findings-ar")
  const arF = await A.page.locator("body").innerText()
  assert.ok(arF.includes("الملاحظات"), "the Arabic findings screen does not render its Arabic title")
  await A.open("/hse/actions", async () => { await A.page.getByText("الإجراءات التصحيحية").first().waitFor({ timeout: 45000 }) })
  await shot(A.page, "06-actions-ar")
  const arA = await A.page.locator("body").innerText()
  assert.ok(arA.includes("الإجراءات التصحيحية"), "the Arabic actions screen does not render its Arabic title")
  assert.equal(await A.page.evaluate(() => document.documentElement.dir), "rtl", "the actions screen is not RTL in Arabic")
  evidence.localization = { dir: "rtl", lang: await A.page.evaluate(() => document.documentElement.lang), findingsTitleAr: true, actionsTitleAr: true }

  say({ result: "PASS", evidence })
} catch (e) {
  say({ result: "FAIL", failedAt: step, error: String(e?.message ?? e).split("\n")[0], evidence })
  process.exitCode = 1
} finally {
  await browser.close()
}
