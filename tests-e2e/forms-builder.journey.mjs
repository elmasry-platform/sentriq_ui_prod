// Real journey: a person signs in on the real portal, creates a form, adds sections and questions in the builder,
// saves, reloads, and the questions are read back from the server (GET /v1/forms/{id}). No mock, no browser storage as source.
// Needs: E2E_BASE_URL (built app, served), E2E_EMAIL, E2E_PASSWORD, E2E_BACKEND_URL. Optional: E2E_SHOTS (folder), CHROME_PATH.
import { chromium } from "playwright-core"
import assert from "node:assert/strict"
import fs from "node:fs"

const need = (k) => { const v = process.env[k]; if (!v) { console.error(`missing env ${k}`); process.exit(2) } return v }
const BASE = need("E2E_BASE_URL").replace(/\/$/, ""), EMAIL = need("E2E_EMAIL"), PASSWORD = need("E2E_PASSWORD"), API = need("E2E_BACKEND_URL").replace(/\/$/, "")
const SHOTS = process.env.E2E_SHOTS || ""
const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14)
const TITLE = `E2E journey ${stamp}`
const S1 = `Site basics ${stamp}`, S2 = `Hazards ${stamp}`, Q1 = `Is the site fenced? ${stamp}`, Q2 = `Any open hazard? ${stamp}`
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: `${SHOTS}/${name}.png` }) } }

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox"] })
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "en-US" })
// The backend answers CORS only for its listed UI origins. This run is served from localhost, so the browser's calls to the backend
// go through this relay: same real backend and database, only the CORS headers are added. Set E2E_NO_RELAY=1 when the app is served from an allowed origin.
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
let createdId = ""
page.on("response", async (res) => { try { if (res.request().method() === "POST" && new URL(res.url()).pathname === "/v1/forms" && res.ok()) createdId = (await res.json()).id } catch {} })
if (!process.env.E2E_NO_RELAY) console.log("NOTE: backend calls are relayed through Node (CORS headers added). Real backend and database; this does NOT prove browser-to-backend CORS.")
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

  step = "open Forms"
  await page.goto(`${BASE}/portal/forms`)
  await page.getByRole("button", { name: "New form", exact: true }).click({ timeout: 30000 })
  await page.getByLabel("Title (English)").fill(TITLE)
  await page.getByRole("button", { name: "Create draft" }).click()
  await page.getByRole("heading", { name: TITLE }).waitFor({ timeout: 30000 })
  await shot(page, "01-form-created")

  step = "open the builder from the form page"
  const edit = page.getByRole("button", { name: "Edit sections and questions" })
  await edit.waitFor({ timeout: 8000 }).catch(() => { throw new Error("there is no way to edit sections and questions on the form page") })
  await edit.click()
  const builder = page.locator(".fb-workspace")
  await builder.waitFor({ timeout: 15000 })

  step = "build two sections with one question each"
  await builder.getByLabel("English section title").fill(S1)
  await builder.getByLabel("Add field type").selectOption("short_text")
  await builder.getByLabel("English question").fill(Q1)
  await builder.getByRole("button", { name: "Add section" }).click()
  await builder.getByLabel("English section title").fill(S2)
  await builder.getByLabel("Add field type").selectOption("boolean")
  await builder.getByLabel("English question").fill(Q2)
  await shot(page, "02-builder-edited")

  step = "save"
  const saved = page.waitForResponse((r) => r.request().method() === "PUT" && /\/v1\/forms\//.test(r.url()), { timeout: 30000 })
  await builder.getByRole("button", { name: "Save draft" }).click()
  const put = await saved
  assert.ok(put.ok(), `save returned ${put.status()}`)
  await builder.locator(".forms-notice").filter({ hasText: "Saved." }).waitFor({ timeout: 15000 })
  await shot(page, "03-saved")
  assert.ok(createdId, "form id not captured from create")

  step = "reload and read back from the server"
  await page.reload()
  const r = await fetch(`${API}/v1/forms/${createdId}`, { headers: { authorization: `Bearer ${token}`, accept: "application/json" } })
  assert.equal(r.status, 200, `GET /v1/forms/${createdId} returned ${r.status}`)
  const row = await r.json()
  const def = row.definition ?? {}
  const qs = def.questions ?? [], ss = def.sections ?? []
  assert.ok(ss.length >= 2, `expected at least 2 sections on the server, got ${ss.length}`)
  assert.ok(qs.length >= 2, `expected at least 2 questions on the server, got ${qs.length}`)
  assert.ok(qs.some((q) => q.title?.en === Q1) && qs.some((q) => q.title?.en === Q2), "question titles were not saved")
  assert.ok(ss.some((s) => s.title?.en === S1) && ss.some((s) => s.title?.en === S2), "section titles were not saved")
  const sec2 = ss.find((s) => s.title?.en === S2); const q2 = qs.find((q) => q.title?.en === Q2)
  assert.equal(q2.sectionId, sec2.id, "question 2 is not in section 2")
  assert.ok(row.revision >= 2, `revision did not move: ${row.revision}`)

  step = "list read"
  const l = await fetch(`${API}/v1/forms?tenantId=${encodeURIComponent(row.workspaceId)}&limit=200`, { headers: { authorization: `Bearer ${token}`, accept: "application/json" } })
  assert.equal(l.status, 200, `GET /v1/forms returned ${l.status}`); const list = await l.json(); const rows = Array.isArray(list) ? list : list.items ?? list.forms ?? []
  assert.ok(rows.some((x) => x.id === createdId), "form missing from GET /v1/forms")

  step = "builder shows saved questions after reload"
  await page.goto(`${BASE}/portal/forms`)
  await page.getByRole("row").filter({ hasText: TITLE }).getByRole("button", { name: "Open" }).click()
  await page.getByRole("button", { name: "Edit sections and questions" }).click()
  await page.locator(".fb-structure").getByText(Q1).waitFor({ timeout: 20000 })
  await page.locator(".fb-structure").getByText(Q2).waitFor({ timeout: 5000 })
  await shot(page, "04-after-reload")
  console.log(JSON.stringify({ result: "PASS", formId: createdId, sections: ss.length, questions: qs.length, revision: row.revision }))
} catch (e) {
  await shot(page, "FAIL").catch(() => {})
  console.log(JSON.stringify({ result: "FAIL", failedAt: step, formId: createdId || null, error: String(e.message).split("\n")[0] }))
  process.exitCode = 1
} finally { await browser.close() }
