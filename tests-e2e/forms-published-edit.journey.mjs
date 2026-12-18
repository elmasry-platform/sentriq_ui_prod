// Real journey: a person signs in, creates a form draft, publishes it, and then finds the published revision
// immutable: the editor refuses edits, and cloning it produces the next revision as a new draft.
// Everything is read back from the server (GET /v1/forms/{id}); nothing is taken from browser storage.
// Needs: E2E_BASE_URL (built app, served), E2E_EMAIL, E2E_PASSWORD, E2E_BACKEND_URL. Optional: E2E_SHOTS (folder), CHROME_PATH.
import { chromium } from "playwright-core"
import assert from "node:assert/strict"
import fs from "node:fs"

const need = (k) => { const v = process.env[k]; if (!v) { console.error(`missing env ${k}`); process.exit(2) } return v }
const BASE = need("E2E_BASE_URL").replace(/\/$/, ""), EMAIL = need("E2E_EMAIL"), PASSWORD = need("E2E_PASSWORD"), API = need("E2E_BACKEND_URL").replace(/\/$/, "")
const SHOTS = process.env.E2E_SHOTS || ""
const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14)
const TITLE = `E2E published edit ${stamp}`
const SECTION = `Permit checks ${stamp}`
const QUESTION = `Is the permit signed? ${stamp}`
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

  step = "create a draft"
  const registerAttempts = await openFormsRegister(page, BASE)
  await page.getByRole("button", { name: "New Form", exact: true }).first().click({ timeout: 45000 })
  await page.getByLabel("Form Title (English)").fill(TITLE)
  await page.getByRole("dialog").getByRole("button", { name: "New Form", exact: true }).click()
  await page.waitForURL((u) => u.pathname.startsWith("/hse/forms/builder") && u.searchParams.get("formId"), { timeout: 45000 })
  const formId = new URL(page.url()).searchParams.get("formId")
  createdId = createdId || formId
  assert.ok(formId, "no formId in the builder URL")
  await page.locator("text=Draft").first().waitFor({ timeout: 45000 })

  step = "write a section and a question"
  await page.getByRole("button", { name: "Add section", exact: true }).first().click({ timeout: 45000 })
  await page.getByLabel("Title (English)").fill(SECTION)
  await page.getByRole("button", { name: "Add question", exact: true }).first().click({ timeout: 45000 })
  await page.getByText("Question 1", { exact: true }).first().click()
  await page.getByLabel("Prompt (English)").fill(QUESTION)
  await page.getByRole("button", { name: "Save Progress", exact: true }).click({ timeout: 45000 })
  await page.getByText("Saved", { exact: true }).first().waitFor({ timeout: 45000 })
  await shot(page, "01-draft-saved")

  step = "publish the revision"
  await page.getByRole("button", { name: "Publish revision", exact: true }).click({ timeout: 45000 })
  await page.getByText("Revision published", { exact: true }).first().waitFor({ timeout: 45000 })
  await page.locator("text=Published").first().waitFor({ timeout: 45000 })
  await shot(page, "02-published")

  step = "the published revision refuses edits"
  await page.getByText(QUESTION, { exact: false }).first().click({ timeout: 45000 })
  const promptBox = page.getByLabel("Prompt (English)")
  assert.equal(await promptBox.isDisabled(), true, "the prompt is still editable on a published revision")

  step = "cloning produces the next revision as a draft"
  await page.getByRole("button", { name: "Clone Revision", exact: true }).click({ timeout: 45000 })
  await page.waitForURL((u) => u.pathname.startsWith("/hse/forms/builder") && u.searchParams.get("formId") && u.searchParams.get("formId") !== formId, { timeout: 45000 })
  const cloneId = new URL(page.url()).searchParams.get("formId")
  await page.locator("text=Draft").first().waitFor({ timeout: 45000 })
  await page.getByText(QUESTION, { exact: false }).first().waitFor({ timeout: 45000 })
  await shot(page, "03-clone-is-a-draft")

  step = "the server agrees about both revisions"
  assert.ok(tenantId, "no tenant id seen on any /v1 request, cannot verify through the API")
  const get = async (id) => {
    const res = await page.request.get(`${API}/v1/forms/${id}?tenantId=${encodeURIComponent(tenantId)}`, { headers: { authorization: `Bearer ${token}` } })
    assert.equal(res.status(), 200, `GET /v1/forms/${id} answered ${res.status()}`)
    return res.json()
  }
  const published = await get(formId)
  const clone = await get(cloneId)
  const publishedText = JSON.stringify(published), cloneText = JSON.stringify(clone)
  assert.ok(publishedText.includes(QUESTION), "the published form does not carry the question")
  assert.ok(publishedText.toLowerCase().includes("published"), "the original form does not read as published")
  assert.ok(cloneText.includes(QUESTION), "the clone does not carry the question")
  assert.ok(cloneText.toLowerCase().includes("draft"), "the clone does not read as a draft")
  assert.notEqual(clone.id, formId, "the clone is the same record as the published form")
  assert.ok(Number(clone.revision) >= 1, `the clone carries revision ${clone.revision}`)

  console.log(JSON.stringify({ result: "PASS", journey: "forms-published-edit", formId, publishedRevision: published.revision, publishedStatus: published.status, cloneId, cloneRevision: clone.revision, cloneStatus: clone.status, tenantId, registerAttempts, title: TITLE }))
} catch (cause) {
  if (SHOTS) { try { await page.screenshot({ path: `${SHOTS}/failure.png`, fullPage: true }) } catch {} }
  console.log(JSON.stringify({ result: "FAIL", journey: "forms-published-edit", failedAt: step, formId: createdId || null, error: String(cause && cause.message ? cause.message : cause).slice(0, 400), apiErrors }))
  process.exitCode = 1
} finally {
  await browser.close()
}
