// Real journey: a person signs in, publishes a shared form once, and then finds that the published revision is
// immutable while its clone stays editable. Everything is read back from the server (GET /v1/forms/{id}).
// The shared published form and its clone are created on the first run and reused after that, so a night of runs
// leaves the tenant the same size it started. The clone's prompt changes every run, so the write is still proven.
// Needs: E2E_BASE_URL (built app, served), E2E_EMAIL, E2E_PASSWORD, E2E_BACKEND_URL. Optional: E2E_SHOTS (folder), CHROME_PATH.
import { chromium } from "playwright-core"
import assert from "node:assert/strict"
import fs from "node:fs"

const need = (k) => { const v = process.env[k]; if (!v) { console.error(`missing env ${k}`); process.exit(2) } return v }
const BASE = need("E2E_BASE_URL").replace(/\/$/, ""), EMAIL = need("E2E_EMAIL"), PASSWORD = need("E2E_PASSWORD"), API = need("E2E_BACKEND_URL").replace(/\/$/, "")
const SHOTS = process.env.E2E_SHOTS || ""
const SHARED_TITLE = "E2E shared published form"
const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14)
const SECTION = `Permit checks ${stamp}`
const PUBLISHED_QUESTION = `Is the permit signed? ${stamp}`
const CLONE_QUESTION = `Is the permit filed? ${stamp}`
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
// The backend answers CORS only for its listed UI origins. This run may be served from localhost, so the browser's
// calls go through this relay: same real backend and database, only the CORS headers are added.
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
let step = "start", publishedId = null, cloneId = null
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
    const res = await page.request.get(`${API}${path}`, { headers: { authorization: `Bearer ${token}` } })
    if (res.status() >= 400) apiErrors.push({ method: "GET", path, status: res.status(), body: (await res.text().catch(() => "")).slice(0, 300) })
    assert.equal(res.status(), 200, `GET ${path} answered ${res.status()}`)
    return res.json()
  }
  const listShared = async () => {
    const body = await api(`/v1/forms?tenantId=${encodeURIComponent(tenantId)}&limit=200`)
    const items = Array.isArray(body) ? body : (body.items ?? [])
    return items.filter((entry) => (entry.titleEn ?? entry.title?.en) === SHARED_TITLE)
  }

  step = "find the shared form, or create it once"
  const registerAttempts = await openFormsRegister(page, BASE)
  assert.ok(tenantId, "no tenant id seen on any /v1 request")
  let shared = await listShared()
  if (shared.length === 0) {
    await page.getByRole("button", { name: "New Form", exact: true }).first().click({ timeout: 45000 })
    await page.getByLabel("Form Title (English)").fill(SHARED_TITLE)
    await page.getByRole("dialog").getByRole("button", { name: "New Form", exact: true }).click()
    await page.waitForURL((u) => u.pathname.startsWith("/hse/forms/builder") && u.searchParams.get("formId"), { timeout: 45000 })
    publishedId = new URL(page.url()).searchParams.get("formId")
    await page.locator("text=Draft").first().waitFor({ timeout: 45000 })
    step = "write the section and question of the shared form"
    await page.getByRole("button", { name: "Add section", exact: true }).first().click({ timeout: 45000 })
    await page.getByText("Section 1", { exact: true }).first().click({ timeout: 45000 })
    await page.getByLabel("Title (English)").fill(SECTION)
    await page.getByRole("button", { name: "Add question", exact: true }).first().click({ timeout: 45000 })
    await page.getByText("Question 1", { exact: true }).first().click({ timeout: 45000 })
    await page.getByLabel("Prompt (English)").fill(PUBLISHED_QUESTION)
    await page.getByRole("button", { name: "Save Progress", exact: true }).click({ timeout: 45000 })
    await page.getByText("Saved", { exact: true }).first().waitFor({ timeout: 45000 })
    step = "publish the shared form"
    await page.getByRole("button", { name: "Publish revision", exact: true }).click({ timeout: 45000 })
    await page.getByText("Revision published", { exact: true }).first().waitFor({ timeout: 45000 })
    shared = await listShared()
  }
  const publishedEntry = shared.find((entry) => String(entry.status).toLowerCase() === "published")
  assert.ok(publishedEntry, `no published record titled "${SHARED_TITLE}" after publishing`)
  publishedId = publishedEntry.id
  const published = await api(`/v1/forms/${publishedId}?tenantId=${encodeURIComponent(tenantId)}`)
  const publishedQuestion = (published.sections?.[0]?.questions?.[0]?.promptEn) ?? ""
  assert.ok(publishedQuestion, "the published revision carries no question prompt")
  await shot(page, "01-shared-form")

  step = "the published revision refuses edits"
  await page.goto(`${BASE}/hse/forms/builder?formId=${publishedId}`)
  await page.getByText(publishedQuestion, { exact: false }).first().click({ timeout: 45000 })
  const promptBox = page.getByLabel("Prompt (English)")
  assert.equal(await promptBox.isDisabled(), true, "the prompt is still editable on a published revision")
  await shot(page, "02-published-refuses-edits")

  step = "find the clone, or make it once"
  let drafts = shared.filter((entry) => String(entry.status).toLowerCase() === "draft")
  if (drafts.length === 0) {
    await page.getByRole("button", { name: "Clone Revision", exact: true }).click({ timeout: 45000 })
    await page.waitForURL((u) => u.pathname.startsWith("/hse/forms/builder") && u.searchParams.get("formId") && u.searchParams.get("formId") !== publishedId, { timeout: 45000 })
    cloneId = new URL(page.url()).searchParams.get("formId")
    await page.locator("text=Draft").first().waitFor({ timeout: 45000 })
  } else {
    cloneId = drafts[0].id
    await page.goto(`${BASE}/hse/forms/builder?formId=${cloneId}`)
    await page.locator("text=Draft").first().waitFor({ timeout: 45000 })
  }
  await shot(page, "03-clone-is-a-draft")

  step = "the clone stays editable, and the write lands"
  const cloneBefore = await api(`/v1/forms/${cloneId}?tenantId=${encodeURIComponent(tenantId)}`)
  const cloneQuestion = cloneBefore.sections?.[0]?.questions?.[0]
  assert.ok(cloneQuestion, "the clone carries no question")
  await page.getByText(cloneQuestion.promptEn, { exact: false }).first().click({ timeout: 45000 })
  await page.getByLabel("Prompt (English)").fill(CLONE_QUESTION)
  await page.getByRole("button", { name: "Save Progress", exact: true }).click({ timeout: 45000 })
  await page.getByText("Saved", { exact: true }).first().waitFor({ timeout: 45000 })
  await page.reload()
  await page.getByText(CLONE_QUESTION, { exact: false }).first().waitFor({ timeout: 45000 })
  await shot(page, "04-clone-rewritten")

  step = "the server agrees about both records, and nothing grew"
  const publishedAfter = await api(`/v1/forms/${publishedId}?tenantId=${encodeURIComponent(tenantId)}`)
  const cloneAfter = await api(`/v1/forms/${cloneId}?tenantId=${encodeURIComponent(tenantId)}`)
  assert.ok(String(publishedAfter.status).toLowerCase().includes("published"), `the published form reads ${publishedAfter.status}`)
  assert.equal(publishedAfter.sections?.[0]?.questions?.[0]?.promptEn, publishedQuestion, "the published revision changed under us")
  assert.ok(String(cloneAfter.status).toLowerCase().includes("draft"), `the clone reads ${cloneAfter.status}`)
  assert.equal(cloneAfter.sections?.[0]?.questions?.[0]?.promptEn, CLONE_QUESTION, "the clone's saved prompt did not come back")
  const finalShared = await listShared()
  assert.equal(finalShared.length, 2, `the tenant now holds ${finalShared.length} records titled "${SHARED_TITLE}", expected the published form and its one clone`)

  console.log(JSON.stringify({ result: "PASS", journey: "forms-published-edit", publishedId, publishedRevision: publishedAfter.revision, publishedStatus: publishedAfter.status, cloneId, cloneRevision: cloneAfter.revision, cloneStatus: cloneAfter.status, recordsWithTitle: finalShared.length, registerAttempts, tenantId }))
} catch (cause) {
  if (SHOTS) { try { await page.screenshot({ path: `${SHOTS}/failure.png`, fullPage: true }) } catch {} }
  console.log(JSON.stringify({ result: "FAIL", journey: "forms-published-edit", failedAt: step, publishedId, cloneId, error: String(cause && cause.message ? cause.message : cause).slice(0, 400), apiErrors }))
  process.exitCode = 1
} finally {
  await browser.close()
}
