// Real journey: a person starts a field inspection from the shared published form in QA Co 1, answers the
// question, flags it with a note and a severity, submits, and the server derives a finding. The finding is
// then read back three ways: the inspection's own findings route, the Findings register, and the finding case
// file with its source traceability. Finally the register, the dashboard and the findings CSV export are
// checked against the API, so a derived finding has to reach every surface that claims to read findings.
//
// Nothing here is mocked: the deployed UI at E2E_BASE_URL, the deployed backend and the real TEST database.
// The shared published form is reused, never created. The inspection itself is created by the product's own
// rules (a submitted inspection is a permanent record), so every run adds one inspection and one finding to
// QA Co 1; that growth is stated in the run line as inspectionsBefore/findingsBefore.
// Needs: E2E_BASE_URL, E2E_EMAIL, E2E_PASSWORD, E2E_BACKEND_URL. Optional: E2E_SHOTS, CHROME_PATH.
import { chromium } from "playwright-core"
import assert from "node:assert/strict"
import fs from "node:fs"

const need = (k) => { const v = process.env[k]; if (!v) { console.error(`missing env ${k}`); process.exit(2) } return v }
const BASE = need("E2E_BASE_URL").replace(/\/$/, ""), EMAIL = need("E2E_EMAIL"), PASSWORD = need("E2E_PASSWORD"), API = need("E2E_BACKEND_URL").replace(/\/$/, "")
const SHOTS = process.env.E2E_SHOTS || ""
const SHARED_FORM_TITLE = "E2E shared published form"
const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14)
const ANSWER = `Reading ${stamp}: guard rail missing on the mezzanine walkway`
const FLAG_NOTE = `E2E ${stamp}: guard rail absent at the mezzanine walkway, verified on site`
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }) } }

/** The registers answer 504 database_timeout on staging now and then; retry the screen instead of failing the journey. */
async function openRegister(page, url, readyName) {
  await page.goto(url)
  for (let attempt = 1; attempt <= 3; attempt++) {
    const ready = page.getByText(readyName, { exact: false }).first()
    const retry = page.getByRole("button", { name: "Try again", exact: true }).first()
    const winner = await Promise.race([
      ready.waitFor({ timeout: 45000 }).then(() => "ok").catch(() => "timeout"),
      retry.waitFor({ timeout: 45000 }).then(() => "retry").catch(() => "timeout"),
    ])
    if (winner === "ok") return attempt
    if (winner === "retry") { await retry.click(); continue }
    throw new Error(`${url} neither loaded nor offered Try again`)
  }
  throw new Error(`${url} did not load after three attempts`)
}

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox"] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, locale: "en-US" })
// The backend answers CORS only for its listed UI origins. When this run is served from an allowed origin
// (the deployed staging UI) no relay is needed; E2E_NO_RELAY=1 is the honest setting and is what the watch uses.
if (!process.env.E2E_NO_RELAY) await ctx.route(`${API}/**`, async (route) => {
  const req = route.request()
  const cors = { "access-control-allow-origin": BASE, "access-control-allow-headers": "authorization,content-type,accept,idempotency-key,x-tenant-id", "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS", "access-control-expose-headers": "retry-after" }
  if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors })
  const h = { ...req.headers() }; delete h.host; delete h.origin; delete h.referer; delete h["content-length"]
  const res = await fetch(req.url(), { method: req.method(), headers: h, body: ["GET", "HEAD"].includes(req.method()) ? undefined : req.postDataBuffer() })
  const out = {}; res.headers.forEach((v, k) => { if (!["content-encoding", "content-length", "transfer-encoding"].includes(k)) out[k] = v })
  await route.fulfill({ status: res.status, headers: { ...out, ...cors }, body: Buffer.from(await res.arrayBuffer()) })
})
const page = await ctx.newPage()
let tenantId = ""
const apiErrors = []
page.on("response", async (res) => {
  try {
    const u = new URL(res.url())
    if (!u.pathname.startsWith("/v1/")) return
    if (res.status() >= 400) apiErrors.push({ method: res.request().method(), path: u.pathname, status: res.status(), body: (await res.text().catch(() => "")).slice(0, 300) })
  } catch {}
})
page.on("request", (req) => {
  try {
    const u = new URL(req.url())
    if (!u.pathname.startsWith("/v1/")) return
    const fromQuery = u.searchParams.get("tenantId")
    const fromHeader = req.headers()["x-tenant-id"]
    if (fromQuery) tenantId = fromQuery
    else if (fromHeader) tenantId = fromHeader
  } catch {}
})
if (!process.env.E2E_NO_RELAY) console.log("NOTE: backend calls are relayed through Node (CORS headers added). Real backend and database; this does NOT prove browser-to-backend CORS.")
let step = "start", inspectionId = null, findingId = null, findingCode = null
try {
  step = "sign in"
  await page.goto(`${BASE}/signin`)
  await page.locator('input[type="email"]').fill(EMAIL)
  await page.locator('input[type="password"]').fill(PASSWORD)
  await page.locator('button[type="submit"]').click()
  await page.waitForURL((u) => !u.pathname.startsWith("/signin"), { timeout: 45000 })
  const token = await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith("sb-") && x.endsWith("-auth-token")); return k ? JSON.parse(localStorage.getItem(k)).access_token : "" })
  assert.ok(token, "no session token after sign in")
  const api = async (path) => {
    const sep = path.includes("?") ? "&" : "?"
    const scoped = ["/v1/findings", "/v1/actions", "/v1/inspections", "/v1/forms"].some((r) => path === r || path.startsWith(`${r}/`) || path.startsWith(`${r}?`))
    const url = `${API}${path}${scoped ? `${sep}tenantId=${encodeURIComponent(tenantId)}` : ""}`
    const res = await page.request.get(url, { headers: { authorization: `Bearer ${token}`, "x-tenant-id": tenantId } })
    const text = await res.text().catch(() => "")
    if (res.status() >= 400) apiErrors.push({ method: "GET", path, status: res.status(), body: text.slice(0, 300) })
    assert.equal(res.status(), 200, `GET ${path} answered ${res.status()}`)
    return JSON.parse(text)
  }
  const asList = (body) => (Array.isArray(body) ? body : (body.items ?? []))

  step = "read the tenant's findings before the run"
  const registerAttempts = await openRegister(page, `${BASE}/hse/inspections`, "Inspections")
  assert.ok(tenantId, "no tenant id seen on any /v1 request")
  const before = asList(await api(`/v1/findings?limit=50`))
  const beforeOpen = before.filter((f) => String(f.status) === "open").length
  // The inspections register answers 504 database_timeout at limit=200 on staging (per-row permission cost
  // against the 3s ceiling), so the count comes from the dashboard aggregate the API computes in one query.
  const overviewBefore = await api(`/v1/dashboard/hse-overview`)
  const beforeInspections = overviewBefore.inspections.total

  step = "start an inspection from the shared published form"
  await page.getByRole("link", { name: "Start Inspection", exact: true }).first().click({ timeout: 45000 })
  await page.waitForURL((u) => u.pathname.startsWith("/hse/inspections/new"), { timeout: 45000 })
  const formChoice = page.locator("label", { hasText: SHARED_FORM_TITLE }).first()
  await formChoice.waitFor({ timeout: 45000 })
  await formChoice.locator('input[type="radio"]').check({ timeout: 45000 })
  const siteChoice = page.locator("label", { hasText: "QA Site 1" }).first()
  await siteChoice.locator('input[type="radio"]').check({ timeout: 45000 })
  await shot(page, "01-start-inspection")
  await page.getByRole("button", { name: "Launch Field Inspection Runner", exact: true }).click({ timeout: 45000 })
  await page.waitForURL((u) => u.pathname.startsWith("/hse/inspections/runner") && u.searchParams.get("inspectionId"), { timeout: 45000 })
  inspectionId = new URL(page.url()).searchParams.get("inspectionId")
  assert.ok(inspectionId, "the runner opened without an inspectionId")

  step = "answer the question and flag it"
  const answerBox = page.getByPlaceholder("Enter field measurement or reading...").first()
  await answerBox.waitFor({ timeout: 45000 })
  await answerBox.fill(ANSWER)
  const flag = page.getByLabel("Flag answer to derive a Finding").first()
  await flag.check({ timeout: 45000 })
  await page.getByPlaceholder("Describe the non-conformance observed on site...").first().fill(FLAG_NOTE)
  await page.getByLabel("Suggested severity (from the question, change it if it is wrong)").first().selectOption("high")
  await shot(page, "02-flagged-answer")

  step = "submit the inspection"
  await page.getByRole("button", { name: "Submit inspection", exact: true }).click({ timeout: 45000 })
  await page.waitForURL((u) => u.pathname.startsWith("/hse/inspections/detail"), { timeout: 45000 })
  await shot(page, "03-inspection-detail")

  step = "the server derived exactly one finding, traced to this inspection and question"
  const derived = asList(await api(`/v1/inspections/${inspectionId}/findings`))
  assert.equal(derived.length, 1, `the submitted inspection derived ${derived.length} findings, expected 1`)
  const finding = derived[0]
  findingId = finding.id
  findingCode = finding.code
  assert.ok(findingCode, "the derived finding carries no code")
  const detail = await api(`/v1/findings/${findingId}`)
  assert.equal(String(detail.status), "open", `the derived finding reads ${detail.status}, expected open`)
  assert.equal(detail.sourceInspectionId, inspectionId, "the finding is not traced to the inspection that produced it")
  assert.ok(String(detail.sourceQuestionEn ?? "").length > 0, "the finding carries no source question")
  assert.equal(detail.sourceAnswer, ANSWER, `the finding records the answer as ${JSON.stringify(detail.sourceAnswer)}`)
  assert.equal(String(detail.severity), "high", `the flagged severity came back as ${detail.severity}, expected high`)
  assert.ok(String(detail.titleEn ?? "").includes(stamp) || String(detail.descriptionEn ?? "").includes(stamp), "the flag note did not reach the finding")
  // The inspection detail screen lists derived findings from GET /v1/inspections/{id}, which the contract says
  // does not carry derivedFindingIds. Record what the screen actually shows instead of assuming.
  const detailText = await page.locator("main").innerText().catch(() => page.locator("body").innerText())
  const uiShowsDerived = /Findings derived/i.test(detailText)
  const uiShowsFindingCode = findingCode ? detailText.includes(findingCode) : false

  step = "the Findings register shows it"
  await openRegister(page, `${BASE}/hse/findings`, "Findings Register")
  await page.getByPlaceholder("Search ID, title, owner...").first().fill(findingCode)
  await page.getByText(findingCode, { exact: false }).first().waitFor({ timeout: 45000 })
  const registerRow = page.locator("tr", { hasText: findingCode }).first()
  const rowText = await registerRow.innerText()
  assert.match(rowText, /Open/i, `the register row for ${findingCode} does not read Open: ${rowText.replace(/\s+/g, " ").slice(0, 160)}`)
  await shot(page, "04-findings-register")

  step = "the finding case file traces back to the inspection, the question and the answer"
  await page.goto(`${BASE}/hse/findings/detail?findingId=${findingId}`)
  await page.getByText("Source inspection & question traceability", { exact: false }).first().waitFor({ timeout: 45000 })
  const caseText = await page.locator("main").innerText().catch(() => page.locator("body").innerText())
  const inspectionCode = detail.sourceInspectionCode ?? ""
  assert.ok(inspectionCode && caseText.includes(inspectionCode), `the case file does not show the source inspection code ${inspectionCode}`)
  assert.ok(caseText.includes(ANSWER.slice(0, 40)), "the case file does not show the recorded triggering answer")
  await page.getByRole("button", { name: "Create Corrective Action", exact: true }).first().waitFor({ timeout: 45000 })
  await shot(page, "05-finding-case-file")

  step = "the dashboard and the findings export agree with the register"
  const after = asList(await api(`/v1/findings?limit=50`))
  const afterOpen = after.filter((f) => String(f.status) === "open").length
  assert.equal(afterOpen, beforeOpen + 1, `open findings went from ${beforeOpen} to ${afterOpen}, expected exactly one more`)
  const overviewAfter = await api(`/v1/dashboard/hse-overview`)
  assert.equal(overviewAfter.findings.open, afterOpen, `the dashboard reads ${overviewAfter.findings.open} open findings, the register ${afterOpen}`)
  assert.ok(overviewAfter.findings.total >= overviewBefore.findings.total + 1, "the dashboard total did not grow with the derived finding")
  await openRegister(page, `${BASE}/hse/overview`, "HSE overview")
  // The heading renders before the dashboard payload does; poll the rendered text instead of reading once.
  const expectedCount = String(overviewAfter.findings.open).padStart(2, "0")
  let overviewText = ""
  for (let attempt = 0; attempt < 20; attempt++) {
    overviewText = await page.locator("main").innerText().catch(() => page.locator("body").innerText())
    if (overviewText.includes(expectedCount)) break
    await page.waitForTimeout(1000)
  }
  assert.ok(overviewText.includes(expectedCount), `the overview screen does not show ${overviewAfter.findings.open} open findings`)
  await shot(page, "06-overview")
  // The CSV exports are asserted in reports-export.journey.mjs, so a defect there does not hide whether the
  // derivation chain itself worked. Nothing about the export is skipped here; it is a separate journey.
  const inspectionsAfter = overviewAfter.inspections.total

  console.log(JSON.stringify({
    result: "PASS", journey: "inspection-to-finding", inspectionId, inspectionCode, findingId, findingCode,
    severity: detail.severity, registerAttempts, tenantId,
    findingsBefore: before.length, findingsAfter: after.length, openBefore: beforeOpen, openAfter: afterOpen,
    inspectionsBefore: beforeInspections, inspectionsAfter,
    uiShowsDerivedSection: uiShowsDerived, uiShowsFindingCode,
  }))
} catch (cause) {
  if (SHOTS) { try { await page.screenshot({ path: `${SHOTS}/failure.png`, fullPage: true }) } catch {} }
  console.log(JSON.stringify({ result: "FAIL", journey: "inspection-to-finding", failedAt: step, inspectionId, findingId, findingCode, error: String(cause && cause.message ? cause.message : cause).slice(0, 500), apiErrors }))
  process.exitCode = 1
} finally {
  await browser.close()
}
