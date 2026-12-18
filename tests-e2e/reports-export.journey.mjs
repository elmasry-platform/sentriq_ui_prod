// Real journey: the reports screen and the three CSV exports, against the deployed UI and backend in QA Co 1.
// Every metric definition the API publishes has to render on the screen, and every export has to carry the
// rows the register holds: a header with data under it, and the codes of records that exist in this company.
// A CSV that answers 200 with blank rows is a defect this journey is built to catch, not something to tolerate.
// Needs: E2E_BASE_URL, E2E_EMAIL, E2E_PASSWORD, E2E_BACKEND_URL. Optional: E2E_SHOTS, CHROME_PATH.
import { chromium } from "playwright-core"
import assert from "node:assert/strict"
import fs from "node:fs"

const need = (k) => { const v = process.env[k]; if (!v) { console.error(`missing env ${k}`); process.exit(2) } return v }
const BASE = need("E2E_BASE_URL").replace(/\/$/, ""), EMAIL = need("E2E_EMAIL"), PASSWORD = need("E2E_PASSWORD"), API = need("E2E_BACKEND_URL").replace(/\/$/, "")
const SHOTS = process.env.E2E_SHOTS || ""
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }) } }

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox"] })
const page = await (await browser.newContext({ viewport: { width: 1440, height: 950 }, locale: "en-US" })).newPage()
let tenantId = ""
const apiErrors = []
page.on("response", async (res) => {
  try {
    const u = new URL(res.url())
    if (!u.pathname.startsWith("/v1/")) return
    if (res.status() >= 400) apiErrors.push({ method: res.request().method(), path: u.pathname, status: res.status(), body: (await res.text().catch(() => "")).slice(0, 300) })
  } catch {}
})
let step = "start"
try {
  step = "sign in"
  await page.goto(`${BASE}/signin`)
  await page.locator('input[type="email"]').fill(EMAIL)
  await page.locator('input[type="password"]').fill(PASSWORD)
  await page.locator('button[type="submit"]').click()
  await page.waitForURL((u) => !u.pathname.startsWith("/signin"), { timeout: 45000 })
  const token = await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith("sb-") && x.endsWith("-auth-token")); return k ? JSON.parse(localStorage.getItem(k)).access_token : "" })
  assert.ok(token, "no session token after sign in")
  const headers = { authorization: `Bearer ${token}`, "x-tenant-id": tenantId }
  const tenantsRes = await page.request.get(`${API}/v1/me/tenants`, { headers: { authorization: `Bearer ${token}`, accept: "application/json" } })
  const tenantsBody = await tenantsRes.json()
  const tenants = Array.isArray(tenantsBody) ? tenantsBody : (tenantsBody.items ?? [])
  const chosen = tenants.find((t) => /QA Co 1/i.test(t.name)) ?? tenants[0]
  assert.ok(chosen, "the account belongs to no company")
  tenantId = chosen.id

  step = "every published metric definition renders on the reports screen"
  const defsRes = await page.request.get(`${API}/v1/reports/definitions?limit=50`, { headers: { ...headers, accept: "application/json" } })
  assert.equal(defsRes.status(), 200, `GET /v1/reports/definitions answered ${defsRes.status()}`)
  const defsBody = await defsRes.json()
  const definitions = Array.isArray(defsBody) ? defsBody : (defsBody.items ?? [])
  assert.ok(definitions.length > 0, "the API publishes no metric definitions")
  await page.goto(`${BASE}/hse/reports`)
  await page.getByText("Metric definitions", { exact: false }).first().waitFor({ timeout: 45000 })
  const reportsText = await page.locator("main").innerText().catch(() => page.locator("body").innerText())
  const missing = definitions.filter((d) => !reportsText.includes(String(d.numeratorEn ?? "").slice(0, 24)))
  assert.equal(missing.length, 0, `the reports screen is missing ${missing.length} metric(s): ${missing.map((d) => d.metricKey).join(", ")}`)
  await shot(page, "01-reports")

  step = "each CSV export carries the rows the register holds"
  const findings = (() => { return null })()
  const results = {}
  for (const dataset of ["inspections", "findings", "actions"]) {
    const res = await page.request.get(`${API}/v1/reports/${dataset}.csv?tenantId=${encodeURIComponent(tenantId)}`, { headers })
    assert.equal(res.status(), 200, `GET /v1/reports/${dataset}.csv answered ${res.status()}`)
    const body = await res.text()
    const lines = body.split(/\r?\n/).filter((l) => l.trim().length > 0)
    assert.ok(lines.length >= 1, `the ${dataset} CSV is empty`)
    const header = lines[0].split(",")
    assert.ok(header.length >= 3, `the ${dataset} CSV header has ${header.length} columns`)
    const rows = lines.slice(1)
    const blankRows = rows.filter((row) => row.split(",").every((cell) => cell.trim() === ""))
    results[dataset] = { header: header.slice(0, 4), rows: rows.length, blankRows: blankRows.length }
    assert.ok(rows.length > 0, `the ${dataset} CSV holds a header and no rows`)
    assert.equal(blankRows.length, 0, `the ${dataset} CSV holds ${blankRows.length} row(s) whose every field is blank (of ${rows.length}); header: ${lines[0].slice(0, 120)}`)
  }

  step = "the findings export names findings that exist"
  const findingsRes = await page.request.get(`${API}/v1/findings?limit=50&tenantId=${encodeURIComponent(tenantId)}`, { headers })
  assert.equal(findingsRes.status(), 200, `GET /v1/findings answered ${findingsRes.status()}`)
  const findingsBody = await findingsRes.json()
  const findingRows = Array.isArray(findingsBody) ? findingsBody : (findingsBody.items ?? [])
  assert.ok(findingRows.length > 0, "no findings in this company to check the export against")
  const findingsCsv = await (await page.request.get(`${API}/v1/reports/findings.csv?tenantId=${encodeURIComponent(tenantId)}`, { headers })).text()
  const codes = findingRows.map((f) => f.code).filter(Boolean)
  const exported = codes.filter((code) => findingsCsv.includes(code))
  assert.equal(exported.length, codes.length, `the findings CSV names ${exported.length} of ${codes.length} findings; missing e.g. ${codes.filter((c) => !exported.includes(c)).slice(0, 3).join(", ")}`)

  console.log(JSON.stringify({ result: "PASS", journey: "reports-export", tenantId, definitions: definitions.length, exports: results, findingsInRegister: codes.length }))
} catch (cause) {
  if (SHOTS) { try { await page.screenshot({ path: `${SHOTS}/failure.png`, fullPage: true }) } catch {} }
  console.log(JSON.stringify({ result: "FAIL", journey: "reports-export", failedAt: step, error: String(cause && cause.message ? cause.message : cause).slice(0, 500), apiErrors }))
  process.exitCode = 1
} finally {
  await browser.close()
}
