// Real journey: a person signs in on the real portal, creates a form draft, adds a section and a question
// in the builder, saves, reloads, and the question is read back from the server (GET /v1/forms/{id}).
// No mock, no browser storage as the source of truth.
// Needs: E2E_BASE_URL (built app, served), E2E_EMAIL, E2E_PASSWORD, E2E_BACKEND_URL. Optional: E2E_SHOTS (folder), CHROME_PATH.
import { chromium } from "playwright-core"
import assert from "node:assert/strict"
import fs from "node:fs"

const need = (k) => { const v = process.env[k]; if (!v) { console.error(`missing env ${k}`); process.exit(2) } return v }
const BASE = need("E2E_BASE_URL").replace(/\/$/, ""), EMAIL = need("E2E_EMAIL"), PASSWORD = need("E2E_PASSWORD"), API = need("E2E_BACKEND_URL").replace(/\/$/, "")
const SHOTS = process.env.E2E_SHOTS || ""
const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14)
const TITLE = `E2E journey ${stamp}`
const SECTION = `Site basics ${stamp}`
const QUESTION = `Is the site fenced? ${stamp}`
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }) } }

/** The forms register intermittently answers 504 database_timeout on staging; retry the screen instead of failing the journey. */
async function openFormsRegister(page, base) {
  await page.goto(`${base}/hse/forms`)
  for (let attempt = 1; attempt <= 3; attempt++) {
    const newForm = page.getByRole("button", { name: "New Form", exact: true }).first()
    const retry = page.getByRole("button", { name: "Try again", exact: true }).first()
    const winner = await Promise.race([
      newForm.waitFor({ timeout: 45000 }).then(() => "ok").catch(() => "timeout"),
      retry.waitFor({ timeout: 45000 }).then(() => "retry").catch(() => "timeout"),
    ])
    if (winner === "ok") return attempt
    if (winner === "retry") { await retry.click(); continue }
    throw new Error("the Company Forms register neither loaded nor offered Try again")
  }
  throw new Error("the Company Forms register did not load after three attempts")
}

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox"] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, locale: "en-US" })
// The backend answers CORS only for its listed UI origins. This run is served from localhost, so the browser's calls
// to the backend go through this relay: same real backend and database, only the CORS headers are added.
// Set E2E_NO_RELAY=1 when the app is served from an allowed origin.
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
let createdId = "", tenantId = ""
const apiErrors = []
page.on("response", async (res) => {
  try {
    const u = new URL(res.url())
    if (!u.pathname.startsWith("/v1/")) return
    if (res.request().method() === "POST" && u.pathname === "/v1/forms" && res.ok()) createdId = (await res.json()).id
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
  await shot(page, "01-signed-in")

  step = "open Company Forms"
  const registerAttempts = await openFormsRegister(page, BASE)
  await page.getByRole("button", { name: "New Form", exact: true }).first().click({ timeout: 45000 })
  await page.getByLabel("Form Title (English)").fill(TITLE)
  await shot(page, "02-new-form-dialog")
  await page.getByRole("dialog").getByRole("button", { name: "New Form", exact: true }).click()

  step = "the builder opens by itself after the draft is created"
  await page.waitForURL((u) => u.pathname.startsWith("/hse/forms/builder") && u.searchParams.get("formId"), { timeout: 45000 })
  const formId = new URL(page.url()).searchParams.get("formId")
  assert.ok(formId, "no formId in the builder URL")
  if (createdId) assert.equal(formId, createdId, "the builder opened a different form than the one the API created")
  await page.locator("text=Draft").first().waitFor({ timeout: 45000 })
  await shot(page, "03-builder-opened-after-create")

  step = "add a section and name it"
  await page.getByRole("button", { name: "Add section", exact: true }).first().click({ timeout: 45000 })
  await page.getByLabel("Title (English)").fill(SECTION)
  await shot(page, "04-section-added")

  step = "add a question and write its prompt"
  await page.getByRole("button", { name: "Add question", exact: true }).first().click({ timeout: 45000 })
  await page.getByText("Question 1", { exact: true }).first().click()
  await page.getByLabel("Prompt (English)").fill(QUESTION)
  await shot(page, "05-question-written")

  step = "save"
  await page.getByRole("button", { name: "Save Progress", exact: true }).click({ timeout: 45000 })
  await page.getByText("Saved", { exact: true }).first().waitFor({ timeout: 45000 })

  step = "reload and read the form back from the server"
  await page.reload()
  await page.getByText(QUESTION, { exact: false }).first().waitFor({ timeout: 45000 })
  await shot(page, "06-reloaded-from-server")

  step = "the API agrees with the screen"
  assert.ok(tenantId, "no tenant id seen on any /v1 request, cannot verify through the API")
  const res = await page.request.get(`${API}/v1/forms/${formId}?tenantId=${encodeURIComponent(tenantId)}`, { headers: { authorization: `Bearer ${token}` } })
  assert.equal(res.status(), 200, `GET /v1/forms/{id} answered ${res.status()}`)
  const body = await res.json()
  const flat = JSON.stringify(body)
  assert.ok(flat.includes(QUESTION), "the saved question prompt is not in the server's answer")
  assert.ok(flat.includes(SECTION), "the saved section title is not in the server's answer")
  const status = (body.status || body.revisionStatus || "").toLowerCase()
  if (status) assert.ok(status.includes("draft"), `the form is ${status}, not a draft`)

  console.log(JSON.stringify({ result: "PASS", journey: "forms-builder", formId, tenantId, title: TITLE, section: SECTION, question: QUESTION }))
} catch (cause) {
  if (SHOTS) { try { await page.screenshot({ path: `${SHOTS}/failure.png`, fullPage: true }) } catch {} }
  console.log(JSON.stringify({ result: "FAIL", journey: "forms-builder", failedAt: step, formId: createdId || null, error: String(cause && cause.message ? cause.message : cause).slice(0, 400), apiErrors }))
  process.exitCode = 1
} finally {
  await browser.close()
}
