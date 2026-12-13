// Real read-only journey: the Findings and Corrective Actions release on deployed staging, with a real signed-in
// session and the real TEST database. It writes nothing: it reads the register, the reports, the dashboard and the
// three portal screens, and it proves the tenant boundary from both directions. No mock, no stubbed response.
//
// Needs:
//   E2E_BASE_URL            deployed UI origin, e.g. https://sentriq-staging-ui.pages.dev
//   E2E_BACKEND_URL         deployed backend origin, e.g. https://sentriq-backend-staging.vercel.app
//   E2E_TENANT_ID           company A (uuid) - the company the signed-in account belongs to
//   E2E_TENANT_B_ID         company B (uuid) - a different TEST company the account must not reach
//   E2E_B_ACTION_ID         one action id that belongs to company B (uuid)
// and either E2E_EMAIL + E2E_PASSWORD, or E2E_STORAGE_STATE holding a real session for a company A account.
// Optional: E2E_SHOTS (screenshot folder), E2E_NO_RELAY=1 (the deployed UI origin is already allowed by the backend),
//           CHROME_PATH.
// Exit codes: 0 pass, 1 a real assertion failed, 2 could not be attempted.

import { chromium } from "playwright-core"
import assert from "node:assert/strict"
import fs from "node:fs"

const need = (k) => { const v = process.env[k]; if (!v) { console.error(`missing env ${k}`); process.exit(2) } return v }
const BASE = need("E2E_BASE_URL").replace(/\/$/, "")
const API = need("E2E_BACKEND_URL").replace(/\/$/, "")
const TENANT = need("E2E_TENANT_ID")
const TENANT_B = need("E2E_TENANT_B_ID")
const B_ACTION = need("E2E_B_ACTION_ID")
const SHOTS = process.env.E2E_SHOTS || ""
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }) } }
const say = (o) => console.log(JSON.stringify(o))

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox"] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, locale: "en-US", ...(process.env.E2E_STORAGE_STATE ? { storageState: process.env.E2E_STORAGE_STATE } : {}) })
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
let token = ""
const evidence = { unauthenticated: [], crossTenant: {}, findings: {}, dashboard: {}, reports: {}, ui: {}, localization: {} }

async function api(method, path, opts = {}) {
  const r = await fetch(`${API}${path}`, { method, headers: { accept: "application/json", ...(opts.anonymous ? {} : { authorization: `Bearer ${token}` }) } })
  const text = await r.text()
  let json = null
  try { json = text ? JSON.parse(text) : null } catch { json = null }
  return { status: r.status, json, text }
}

/** A PostgREST read with the caller's own token: the same RLS the UI is subject to. */
async function supa(resource, query) {
  return await page.evaluate(async ([resource, query]) => {
    const k = Object.keys(localStorage).find((x) => x.startsWith("sb-") && x.endsWith("-auth-token"))
    if (!k) return { status: 0, text: "no session in storage" }
    const tok = JSON.parse(localStorage.getItem(k)).access_token
    let anon = ""
    for (const s of [...document.querySelectorAll("script[src]")].map((e) => e.src)) {
      try { const t = await (await fetch(s)).text(); const i = t.indexOf("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9."); if (i >= 0) { anon = t.slice(i).split('"')[0]; break } } catch { }
    }
    const ref = k.replace(/^sb-/, "").replace(/-auth-token$/, "")
    const r = await fetch(`https://${ref}.supabase.co/rest/v1/${resource}?${new URLSearchParams(query)}`, { headers: { apikey: anon, authorization: `Bearer ${tok}`, "Accept-Profile": "api" } })
    return { status: r.status, text: (await r.text()).slice(0, 800) }
  }, [resource, query])
}

async function openPortal(path, ready) {
  await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" })
  await page.getByRole("status", { name: /Checking your session|Resolving your access/i }).waitFor({ state: "hidden", timeout: 45000 }).catch(() => { })
  if (ready) await ready()
}

let step = "start"
try {
  step = "sign in on the deployed UI"
  if (process.env.E2E_EMAIL && process.env.E2E_PASSWORD) {
    await page.goto(`${BASE}/portal/login`, { waitUntil: "domcontentloaded" })
    await page.locator('input[type="email"]').fill(process.env.E2E_EMAIL)
    await page.locator('input[type="password"]').fill(process.env.E2E_PASSWORD)
    await page.locator('button[type="submit"]').click()
    await page.waitForURL((u) => u.pathname.startsWith("/portal") && !u.pathname.startsWith("/portal/login"), { timeout: 45000 })
  } else if (process.env.E2E_STORAGE_STATE) {
    await page.goto(`${BASE}/portal`, { waitUntil: "domcontentloaded" })
  } else { console.error("missing env E2E_EMAIL + E2E_PASSWORD, or E2E_STORAGE_STATE"); process.exit(2) }
  token = await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith("sb-") && x.endsWith("-auth-token")); return k ? JSON.parse(localStorage.getItem(k)).access_token : "" })
  assert.ok(token, "no session token after sign in")

  step = "scenario 5: unauthenticated requests are rejected"
  for (const p of ["/v1/findings", "/v1/actions", "/v1/dashboard", "/v1/reports/findings", "/v1/reports/actions"]) {
    const r = await api("GET", `${p}?tenantId=${TENANT}`, { anonymous: true })
    assert.equal(r.status, 401, `${p} without a token returned ${r.status}, expected 401`)
    evidence.unauthenticated.push({ path: p, status: r.status })
  }

  step = "scenario 5: company B is not reachable, even by supplying its ids"
  const cf = await api("GET", `/v1/findings?tenantId=${TENANT_B}`)
  const cfRows = Array.isArray(cf.json) ? cf.json : []
  assert.ok([400, 403, 404].includes(cf.status) || cfRows.length === 0, `GET /v1/findings?tenantId=<company B> returned ${cf.status} with ${cfRows.length} rows`)
  evidence.crossTenant.findingsList = { status: cf.status, rows: cfRows.length }
  const ca = await api("GET", `/v1/actions?tenantId=${TENANT_B}`)
  const caRows = Array.isArray(ca.json) ? ca.json : []
  assert.ok([400, 403, 404].includes(ca.status) || caRows.length === 0, `GET /v1/actions?tenantId=<company B> returned ${ca.status} with ${caRows.length} rows`)
  evidence.crossTenant.actionsList = { status: ca.status, rows: caRows.length }
  const cone = await api("GET", `/v1/actions/${B_ACTION}?tenantId=${TENANT_B}`)
  assert.notEqual(cone.status, 200, "another company's action is readable by id")
  evidence.crossTenant.actionById = { status: cone.status }
  const cdash = await api("GET", `/v1/dashboard?tenantId=${TENANT_B}`)
  const cd = cdash.json ?? {}
  assert.ok([400, 403, 404].includes(cdash.status) || !Number(cd?.findingsTotal), `the dashboard of company B returned findingsTotal ${cd?.findingsTotal} to a company A caller`)
  evidence.crossTenant.dashboard = { status: cdash.status, findingsTotal: cd?.findingsTotal ?? null }
  const sitesB = await supa("v_sites", { workspaceId: `eq.${TENANT_B}`, select: "id,name" })
  assert.equal(sitesB.status, 200, `v_sites for company B returned ${sitesB.status}`)
  assert.equal(sitesB.text, "[]", `company A can read company B's sites: ${sitesB.text.slice(0, 120)}`)
  evidence.crossTenant.sites = { status: sitesB.status, rows: 0 }

  step = "scenario 2: the findings register, its filters, and the tenant scope of every row"
  const list = await api("GET", `/v1/findings?tenantId=${TENANT}&limit=100`)
  assert.equal(list.status, 200, `GET /v1/findings returned ${list.status}`)
  const rows = Array.isArray(list.json) ? list.json : []
  assert.ok(rows.length > 0, "the company has no findings, so the register assertions have nothing to read")
  assert.ok(rows.every((f) => f.workspaceId === TENANT), "the register returned a finding from another company")
  for (const f of rows) { assert.ok(f.id && f.inspectionId && f.siteId && f.title && f.priority && f.status, `a finding row is missing a field: ${JSON.stringify(f).slice(0, 200)}`) }
  const open = await api("GET", `/v1/findings?tenantId=${TENANT}&status=open&limit=100`)
  const openRows = Array.isArray(open.json) ? open.json : []
  assert.ok(openRows.every((f) => f.status === "open"), "the open filter returned a finding that is not open")
  const resolved = await api("GET", `/v1/findings?tenantId=${TENANT}&status=resolved&limit=100`)
  const resolvedRows = Array.isArray(resolved.json) ? resolved.json : []
  assert.ok(resolvedRows.every((f) => f.status === "resolved"), "the resolved filter returned a finding that is not resolved")
  const one = rows[0]
  const byInspection = await api("GET", `/v1/findings?tenantId=${TENANT}&inspectionId=${one.inspectionId}&limit=100`)
  const byInspectionRows = Array.isArray(byInspection.json) ? byInspection.json : []
  assert.ok(byInspectionRows.length >= 1 && byInspectionRows.every((f) => f.inspectionId === one.inspectionId), "the inspection filter did not return that inspection's findings")
  assert.ok(byInspectionRows.some((f) => f.id === one.id), "the inspection filter dropped the finding it should contain")
  evidence.findings = { total: rows.length, open: openRows.length, resolved: resolvedRows.length, sample: { id: one.id, title: one.title, priority: one.priority, status: one.status, siteId: one.siteId, inspectionId: one.inspectionId }, byInspection: byInspectionRows.length }

  step = "scenario 2: an action of this company reads back with its owner, priority, status and revision"
  const actions = await api("GET", `/v1/actions?tenantId=${TENANT}&limit=100`)
  assert.equal(actions.status, 200, `GET /v1/actions returned ${actions.status}`)
  const aRows = Array.isArray(actions.json) ? actions.json : []
  assert.ok(aRows.every((a) => a.workspaceId === TENANT), "the actions list returned a row from another company")
  if (aRows.length) {
    const a0 = aRows[0]
    const detail = await api("GET", `/v1/actions/${a0.id}?tenantId=${TENANT}`)
    assert.equal(detail.status, 200, `GET /v1/actions/{id} returned ${detail.status}`)
    assert.equal(detail.json.id, a0.id, "the detail returned a different action")
    assert.ok(Number(detail.json.revision) >= 1, "the action has no revision")
    const updates = await api("GET", `/v1/actions/${a0.id}/updates?tenantId=${TENANT}`)
    assert.equal(updates.status, 200, `GET /v1/actions/{id}/updates returned ${updates.status}`)
    const hist = Array.isArray(updates.json) ? updates.json : []
    assert.ok(hist.length >= 1, "the action history is empty")
    assert.ok(hist.every((u) => u.at && !Number.isNaN(Date.parse(u.at))), "a history row has no readable timestamp")
    evidence.action = { id: a0.id, status: a0.status, revision: a0.revision, historyRows: hist.length, actors: [...new Set(hist.map((u) => u.actorName ?? u.actorId ?? "unknown"))].slice(0, 3) }
  } else { evidence.action = { note: "this company has no actions yet; the action detail and history assertions had nothing to read" } }

  step = "scenario 4: the dashboard and the reports agree with the rows the API returns"
  const dash = await api("GET", `/v1/dashboard?tenantId=${TENANT}`)
  assert.equal(dash.status, 200, `GET /v1/dashboard returned ${dash.status}`)
  const s = dash.json ?? {}
  assert.ok(Number(s.findingsTotal) >= rows.length, `dashboard findingsTotal ${s.findingsTotal} is below the ${rows.length} findings the API returns`)
  assert.ok(Number(s.actionsTotal) >= aRows.length, `dashboard actionsTotal ${s.actionsTotal} is below the ${aRows.length} actions the API returns`)
  const sumByStatus = Object.values(s.actionsByStatus ?? {}).reduce((n, v) => n + Number(v), 0)
  assert.equal(sumByStatus, Number(s.actionsTotal), `actionsByStatus sums to ${sumByStatus} but actionsTotal is ${s.actionsTotal}`)
  const fBySite = (s.findingsBySite ?? []).reduce((n, r) => n + Number(r.count), 0)
  assert.ok(fBySite <= Number(s.findingsTotal), `findingsBySite sums to ${fBySite}, above findingsTotal ${s.findingsTotal}`)
  evidence.dashboard = { findingsTotal: s.findingsTotal, actionsTotal: s.actionsTotal, actionsByStatus: s.actionsByStatus, findingsBySite: (s.findingsBySite ?? []).length, apiFindings: rows.length, apiActions: aRows.length }

  const rf = await api("GET", `/v1/reports/findings?tenantId=${TENANT}`)
  assert.equal(rf.status, 200, `GET /v1/reports/findings returned ${rf.status}`)
  const rfRows = Array.isArray(rf.json) ? rf.json : []
  assert.ok(rfRows.length >= 1, "the findings report returned no rows for a company that has findings")
  assert.ok(rfRows.every((r) => r.id && r.site !== undefined && r.title), "a findings report row is missing a field")
  const ra = await api("GET", `/v1/reports/actions?tenantId=${TENANT}`)
  assert.equal(ra.status, 200, `GET /v1/reports/actions returned ${ra.status}`)
  const csv = await fetch(`${API}/v1/reports/findings.csv?tenantId=${TENANT}`, { headers: { authorization: `Bearer ${token}` } })
  assert.equal(csv.status, 200, `the findings CSV returned ${csv.status}`)
  const csvText = await csv.text()
  assert.ok(csvText.split("\n").filter(Boolean).length >= 2, "the findings CSV has no data rows")
  const foreign = await api("GET", `/v1/reports/findings?tenantId=${TENANT}&siteId=${TENANT_B}`)
  const foreignRows = Array.isArray(foreign.json) ? foreign.json : []
  assert.ok([400, 403, 404].includes(foreign.status) || foreignRows.length === 0, "a site filter with another company's id returned rows")
  evidence.reports = { findings: rfRows.length, actions: (Array.isArray(ra.json) ? ra.json : []).length, csvRows: csvText.split("\n").filter(Boolean).length - 1, foreignSiteFilter: { status: foreign.status, rows: foreignRows.length } }

  step = "scenario 6: /portal/findings renders the register in English"
  await openPortal("/portal/findings", async () => { await page.getByRole("table").first().waitFor({ timeout: 45000 }) })
  await shot(page, "01-findings-en")
  const fTable = await page.getByRole("table").first().innerText()
  assert.ok(fTable.includes(one.title), `the findings table does not show the finding "${one.title}"`)
  evidence.ui.findings = { rows: await page.getByRole("row").count(), sample: fTable.replace(/\s+/g, " ").slice(0, 200) }

  step = "scenario 6: /portal/actions renders the register and its history"
  await openPortal("/portal/actions", async () => { await page.getByRole("table").or(page.getByText("No corrective actions yet")).first().waitFor({ timeout: 45000 }) })
  await shot(page, "02-actions-en")
  const aText = await page.locator("body").innerText()
  assert.ok(/Corrective actions/.test(aText), "the actions screen does not render its title")
  if (aRows.length) {
    assert.ok(aText.includes(aRows[0].title), `the actions table does not show the action "${aRows[0].title}"`)
    const row = page.getByRole("row").filter({ hasText: aRows[0].title }).first()
    await row.getByRole("button").first().click().catch(() => { })
    await page.getByText("History").first().waitFor({ timeout: 20000 }).catch(() => { })
    await shot(page, "03-action-detail-en")
    const dText = await page.locator("body").innerText()
    assert.ok(dText.includes("History"), "the action detail shows no History section")
    evidence.ui.actionDetail = { hasHistory: true, text: dText.replace(/\s+/g, " ").slice(0, 240) }
  }
  evidence.ui.actions = { text: aText.replace(/\s+/g, " ").slice(0, 200) }

  step = "scenario 6: /portal/dashboard renders the counts"
  // The nav carries the word "Findings" on every screen, so the page is ready only once its own subtitle and a
  // rendered number are on screen: waiting for the nav word would read the dashboard before its counts arrive.
  await openPortal("/portal/dashboard", async () => {
    await page.getByText("What the inspections have found so far", { exact: false }).first().waitFor({ timeout: 45000 })
    await page.waitForFunction((n) => document.body.innerText.includes(String(n)), String(s.findingsTotal), { timeout: 45000 })
  })
  await shot(page, "04-dashboard-en")
  const dText = await page.locator("body").innerText()
  assert.ok(/Findings/.test(dText) && /Corrective actions/.test(dText), "the dashboard does not render the findings and actions counts")
  assert.ok(dText.includes(String(s.findingsTotal)), `the dashboard screen does not show the findingsTotal ${s.findingsTotal} the API returned`)
  evidence.ui.dashboard = { showsFindingsTotal: dText.includes(String(s.findingsTotal)), text: dText.replace(/\s+/g, " ").slice(0, 240) }

  step = "scenario 6: Arabic and RTL on the findings and actions screens"
  await openPortal("/portal/findings", async () => { await page.getByRole("table").first().waitFor({ timeout: 45000 }) })
  await page.getByRole("button", { name: /Switch to Arabic/i }).first().click()
  await page.waitForFunction(() => document.documentElement.dir === "rtl", null, { timeout: 20000 })
  await page.getByText("الملاحظات").first().waitFor({ timeout: 20000 })
  await shot(page, "05-findings-ar")
  const arF = await page.locator("body").innerText()
  assert.ok(arF.includes("الملاحظات"), "the Arabic findings screen does not render its Arabic title")
  await openPortal("/portal/actions", async () => { await page.getByText("الإجراءات التصحيحية").first().waitFor({ timeout: 45000 }) })
  await shot(page, "06-actions-ar")
  const arA = await page.locator("body").innerText()
  assert.ok(arA.includes("الإجراءات التصحيحية"), "the Arabic actions screen does not render its Arabic title")
  assert.equal(await page.evaluate(() => document.documentElement.dir), "rtl", "the actions screen is not RTL in Arabic")
  evidence.localization = { dir: await page.evaluate(() => document.documentElement.dir), lang: await page.evaluate(() => document.documentElement.lang), findingsTitleAr: arF.includes("الملاحظات"), actionsTitleAr: arA.includes("الإجراءات التصحيحية") }

  say({ result: "PASS", evidence })
} catch (e) {
  await shot(page, "FAIL").catch(() => { })
  say({ result: "FAIL", failedAt: step, error: String(e?.message ?? e).split("\n")[0], evidence })
  process.exitCode = 1
} finally {
  await browser.close()
}
