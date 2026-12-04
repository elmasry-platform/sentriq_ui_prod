// Real journey: a PUBLISHED form is edited in place.
// A company superadmin opens a published form from the list, edits a question, saves, reloads, and the change is read back
// from the server (GET /v1/forms/{id}): still published, new content, revision and updatedAt moved. No publish step, no new version.
// Needs: E2E_BASE_URL (built app, served), E2E_EMAIL, E2E_PASSWORD, E2E_BACKEND_URL. Optional: E2E_SHOTS (folder), CHROME_PATH,
// E2E_PUBLISHED_TITLE (default "E2E published probe" - the published form in that tenant this journey edits each run).
import { chromium } from "playwright-core"
import assert from "node:assert/strict"
import fs from "node:fs"

const need = (k) => { const v = process.env[k]; if (!v) { console.error(`missing env ${k}`); process.exit(2) } return v }
const BASE = need("E2E_BASE_URL").replace(/\/$/, ""), EMAIL = need("E2E_EMAIL"), PASSWORD = need("E2E_PASSWORD"), API = need("E2E_BACKEND_URL").replace(/\/$/, "")
const SHOTS = process.env.E2E_SHOTS || ""
const TITLE = process.env.E2E_PUBLISHED_TITLE || "E2E published probe"
const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14)
const EDITED = `Edited by journey ${stamp}`
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: `${SHOTS}/${name}.png` }) } }

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox"] })
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "en-US" })
// Same relay rule as forms-builder.journey.mjs: only for a run served from an origin the backend does not list.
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
let formId = "", tenantId = ""
page.on("request", (r) => { const u = r.url(); const m = u.match(/\/v1\/forms\?[^#]*tenantId=([0-9a-f-]{36})/); if (m && !tenantId) tenantId = m[1] })
let step = "start"
try {
  step = "sign in"
  await page.goto(`${BASE}/portal/login`)
  await page.locator('input[type="email"]').fill(EMAIL)
  await page.locator('input[type="password"]').fill(PASSWORD)
  await page.locator('button[type="submit"]').click()
  await page.waitForURL((u) => u.pathname.startsWith("/portal") && !u.pathname.startsWith("/portal/login"), { timeout: 30000 })
  const token = await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith("sb-") && x.endsWith("-auth-token")); return k ? JSON.parse(localStorage.getItem(k)).access_token : "" })
  assert.ok(token, "no session token after sign in")
  const api = async (method, path, body) => {
    const r = await fetch(`${API}${path}`, { method, headers: { authorization: `Bearer ${token}`, accept: "application/json", "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined })
    if (!r.ok) { const t = await r.text(); assert.fail(`${method} ${path} returned ${r.status}: ${t.slice(0, 200)}`) }
    return r.status === 204 ? null : r.json()
  }

  step = "open Forms and find the published form"
  await page.goto(`${BASE}/portal/forms`)
  await page.getByRole("button", { name: "New form", exact: true }).waitFor({ timeout: 30000 })
  assert.ok(tenantId, "tenant id not seen on the forms list request")
  const list = await api("GET", `/v1/forms?tenantId=${encodeURIComponent(tenantId)}&limit=200`)
  const rows = Array.isArray(list) ? list : list.items ?? list.forms ?? []
  const target = rows.find((x) => (x.title?.en || x.title?.ar) === TITLE)
  assert.ok(target, `no form titled "${TITLE}" in this tenant; create and publish one first`)
  formId = target.id
  const before = await api("GET", `/v1/forms/${formId}`)
  assert.equal(before.status, "published", `the form is ${before.status}, the journey needs a published one`)
  const q0 = (before.definition?.questions ?? [])[0]
  assert.ok(q0, "the published form has no questions to edit")

  step = "the list row offers Edit on a published form"
  const row = page.getByRole("row").filter({ hasText: TITLE })
  const editButton = row.getByRole("button", { name: "Edit sections and questions" })
  await shot(page, "01-list-published-row")
  await editButton.click({ timeout: 20000 }).catch(() => { throw new Error("no Edit sections and questions action on a published row") })

  step = "edit a question in the builder"
  const builder = page.locator(".fb-workspace")
  await builder.waitFor({ timeout: 30000 })
  await page.locator(".fb-structure").getByText(q0.title.en, { exact: false }).first().click()
  await builder.getByLabel("English question").fill(EDITED)
  await shot(page, "02-builder-edited")

  step = "save"
  const saved = page.waitForResponse((r) => r.request().method() === "PUT" && new RegExp(`/v1/forms/${formId}`).test(r.url()), { timeout: 30000 })
  await builder.getByRole("button", { name: /Save (changes|draft)/ }).click()
  const put = await saved
  assert.ok(put.ok(), `save returned ${put.status()}`)
  await builder.locator(".forms-notice").filter({ hasText: "Saved." }).waitFor({ timeout: 15000 })
  await shot(page, "03-saved")

  step = "reload and read the form back from the server"
  await page.reload()
  const after = await api("GET", `/v1/forms/${formId}`)
  assert.equal(after.status, "published", `after saving, the form is ${after.status}, expected still published`)
  const q1 = (after.definition?.questions ?? []).find((q) => q.id === q0.id)
  assert.equal(q1?.title?.en, EDITED, "the served question title did not change")
  assert.ok(after.revision > before.revision, `revision did not move: ${before.revision} -> ${after.revision}`)
  assert.ok(new Date(after.updatedAt) > new Date(before.updatedAt), `updatedAt did not move: ${before.updatedAt} -> ${after.updatedAt}`)

  step = "the list still shows the form as published and the builder shows the new title"
  await page.goto(`${BASE}/portal/forms`)
  const statusCell = page.getByRole("row").filter({ hasText: TITLE })
  await statusCell.getByText("Published").first().waitFor({ timeout: 20000 })
  await shot(page, "04-list-after-save")
  await statusCell.getByRole("button", { name: "Edit sections and questions" }).click({ timeout: 20000 })
  await page.locator(".fb-structure").getByText(EDITED, { exact: false }).first().waitFor({ timeout: 20000 })
  await shot(page, "05-builder-after-reload")
  console.log(JSON.stringify({ result: "PASS", formId, title: TITLE, status: after.status, revisionBefore: before.revision, revisionAfter: after.revision, updatedBefore: before.updatedAt, updatedAfter: after.updatedAt, question: EDITED }))
} catch (e) {
  await shot(page, "FAIL").catch(() => {})
  console.log(JSON.stringify({ result: "FAIL", failedAt: step, formId: formId || null, error: String(e.message).split("\n")[0] }))
  process.exitCode = 1
} finally { await browser.close() }
