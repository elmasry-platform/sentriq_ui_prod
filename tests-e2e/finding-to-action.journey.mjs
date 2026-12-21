// Real journey: a person opens a finding in QA Co 1, creates a corrective action from it through the case
// file dialog, and the action has to reach every surface that reads actions: the finding's linked actions,
// the Corrective Actions register, the action case file with its origin chain and audit history, and the
// HSE overview. The product's separation-of-duties rule is asserted too: assignee and reviewer must be two
// different people, and the dialog must refuse the same person on both sides.
//
// The action is created once and reused: a second run finds the action already linked to the finding and
// re-asserts the reads instead of creating another. The two directory people the dialog needs are ensured by
// name first (setup, through the product's own API), because QA Co 1's workforce directory starts empty.
// Needs: E2E_BASE_URL, E2E_EMAIL, E2E_PASSWORD, E2E_BACKEND_URL. Optional: E2E_SHOTS, CHROME_PATH.
import { chromium } from "playwright-core"
import assert from "node:assert/strict"
import fs from "node:fs"

const need = (k) => { const v = process.env[k]; if (!v) { console.error(`missing env ${k}`); process.exit(2) } return v }
const BASE = need("E2E_BASE_URL").replace(/\/$/, ""), EMAIL = need("E2E_EMAIL"), PASSWORD = need("E2E_PASSWORD"), API = need("E2E_BACKEND_URL").replace(/\/$/, "")
const SHOTS = process.env.E2E_SHOTS || ""
const SITE_ID = process.env.E2E_SITE_ID || "2f52f0c1-90c1-4546-ad66-f51dc3a03635"
const ASSIGNEE = "QA E2E Assignee", REVIEWER = "QA E2E Reviewer"
const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14)
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }) } }

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox"] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, locale: "en-US" })
const page = await ctx.newPage()
let tenantId = ""
const apiErrors = []
page.on("response", async (res) => {
  try {
    const u = new URL(res.url())
    if (!u.pathname.startsWith("/v1/")) return
    if (res.status() >= 400) apiErrors.push({ method: res.request().method(), path: u.pathname, status: res.status(), body: (await res.text().catch(() => "")).slice(0, 400) })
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
let step = "start", findingId = null, findingCode = null, actionId = null, actionCode = null
try {
  step = "sign in"
  await page.goto(`${BASE}/signin`)
  await page.locator('input[type="email"]').fill(EMAIL)
  await page.locator('input[type="password"]').fill(PASSWORD)
  await page.locator('button[type="submit"]').click()
  await page.waitForURL((u) => !u.pathname.startsWith("/signin"), { timeout: 45000 })
  const token = await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith("sb-") && x.endsWith("-auth-token")); return k ? JSON.parse(localStorage.getItem(k)).access_token : "" })
  assert.ok(token, "no session token after sign in")
  // The company the journey runs in: the account's own tenant list, not a hard-coded id.
  const tenantsRes = await page.request.get(`${API}/v1/me/tenants`, { headers: { authorization: `Bearer ${token}`, accept: "application/json" } })
  assert.equal(tenantsRes.status(), 200, `GET /v1/me/tenants answered ${tenantsRes.status()}`)
  const tenantsBody = await tenantsRes.json()
  const tenants = Array.isArray(tenantsBody) ? tenantsBody : (tenantsBody.items ?? [])
  const chosen = tenants.find((t) => /QA Co 1/i.test(t.name)) ?? tenants[0]
  assert.ok(chosen, "the account belongs to no company")
  tenantId = chosen.id
  const QUERY = ["/v1/findings", "/v1/actions", "/v1/inspections", "/v1/forms"]
  const api = async (path, method = "GET", body) => {
    let url = `${API}${path}`
    if (QUERY.some((r) => path === r || path.startsWith(`${r}/`) || path.startsWith(`${r}?`))) url += (path.includes("?") ? "&" : "?") + `tenantId=${encodeURIComponent(tenantId)}`
    const headers = { authorization: `Bearer ${token}`, accept: "application/json", "x-tenant-id": tenantId }
    if (body !== undefined) headers["content-type"] = "application/json"
    const res = await page.request.fetch(url, { method, headers, data: body === undefined ? undefined : body })
    const text = await res.text().catch(() => "")
    if (res.status() >= 400) apiErrors.push({ method, path, status: res.status(), body: text.slice(0, 400) })
    return { status: res.status(), body: text ? JSON.parse(text) : null }
  }
  const asList = (body) => (Array.isArray(body) ? body : (body?.items ?? []))

  step = "the workforce directory holds the two people the dialog needs"
  let people = asList((await api(`/v1/people?limit=100`)).body)
  for (const [name, email, role] of [[ASSIGNEE, "qa-e2e-assignee@test.invalid", "inspector"], [REVIEWER, "qa-e2e-reviewer@test.invalid", "supervisor"]]) {
    if (!people.some((p) => p.name === name)) {
      const made = await api(`/v1/people`, "POST", { name, email, jobTitle: "E2E fixture", membershipRole: role, primarySiteId: SITE_ID })
      assert.ok(made.status < 300, `creating the fixture person ${name} answered ${made.status}`)
      people = asList((await api(`/v1/people?limit=100`)).body)
    }
  }
  const assignee = people.find((p) => p.name === ASSIGNEE), reviewer = people.find((p) => p.name === REVIEWER)
  assert.ok(assignee && reviewer, "the two fixture people are not in the directory")

  step = "pick an open finding with no action yet"
  const findings = asList((await api(`/v1/findings?limit=50`)).body)
  const open = findings.filter((f) => String(f.status) === "open" || String(f.status) === "action_created")
  assert.ok(open.length > 0, "no finding in QA Co 1 to build a corrective action from")
  const existingActions = asList((await api(`/v1/actions?limit=50`)).body)
  const reusable = existingActions.find((a) => open.some((f) => f.id === a.findingId))
  const target = reusable ? open.find((f) => f.id === reusable.findingId) : open[0]
  findingId = target.id
  findingCode = target.code

  step = "open the finding case file"
  await page.goto(`${BASE}/hse/findings/detail?findingId=${findingId}`)
  await page.getByText("Source inspection & question traceability", { exact: false }).first().waitFor({ timeout: 45000 })
  await page.getByRole("button", { name: "Create Corrective Action", exact: true }).first().click({ timeout: 45000 })
  const dialog = page.getByRole("dialog").filter({ hasText: "Corrective Action Title" }).first()
  await dialog.waitFor({ timeout: 45000 })
  await shot(page, "01-create-action-dialog")

  step = "the dialog refuses the same person as assignee and reviewer"
  const titleBox = dialog.getByLabel(/Corrective Action Title/i).first()
  const scopeBox = dialog.getByLabel(/Corrective Work Scope/i).first()
  const assigneeBox = dialog.getByLabel(/Action Assignee/i).first()
  const reviewerBox = dialog.getByLabel(/Independent Closure Reviewer/i).first()
  await titleBox.fill(`E2E action ${stamp}`)
  await scopeBox.fill("Install the missing guard rail on the mezzanine walkway and record the load test that verifies it.")
  await assigneeBox.selectOption({ label: ASSIGNEE })
  // The four-eye rule is enforced in the dialog by disabling the chosen assignee in the reviewer list,
  // so the same person cannot be picked twice. Assert that, not an error message that never appears.
  const reviewerOption = reviewerBox.locator("option", { hasText: ASSIGNEE }).first()
  assert.equal(await reviewerOption.isDisabled(), true, "the reviewer list still offers the chosen assignee")
  assert.equal(await reviewerBox.inputValue(), "", "the reviewer select already holds a value")
  await shot(page, "02-four-eye-refusal")

  step = "create the action with two different people"
  await reviewerBox.selectOption({ label: REVIEWER })
  const due = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
  const dueBox = dialog.getByLabel(/Target Closure Due Date/i).first()
  await dueBox.fill(due)
  // The product refuses a second open action for the same finding and assignee (duplicate_action), so a re-run
  // reuses the action the first run created, exactly as the header says, instead of failing on its own record.
  if (reusable) {
    actionId = reusable.id
    actionCode = reusable.code
    await page.keyboard.press("Escape").catch(() => {})
    await dialog.waitFor({ state: "detached", timeout: 15000 }).catch(() => {})
  } else {
    await dialog.getByRole("button", { name: "Create Corrective Action", exact: true }).click({ timeout: 45000 })
    // Either the dialog closes and the action is real, or the product refuses and the refusal is the finding.
    const settled = await Promise.race([
      dialog.waitFor({ state: "detached", timeout: 30000 }).then(() => "created").catch(() => "timeout"),
      page.waitForTimeout(30000).then(() => "timeout"),
    ])
    if (settled !== "created") {
      const dialogText = await dialog.innerText().catch(() => "")
      throw new Error(`the dialog did not accept the corrective action; it still shows: ${dialogText.replace(/\s+/g, " ").slice(0, 300)}`)
    }
  }

  step = "the server holds the action and links it to the finding"
  const actionsAfter = asList((await api(`/v1/actions?limit=50`)).body)
  const created = actionsAfter.find((a) => a.findingId === findingId && (!actionId || a.id === actionId)) ?? actionsAfter.find((a) => a.findingId === findingId)
  assert.ok(created, `no corrective action is linked to ${findingCode} after the dialog reported success`)
  actionId = created.id
  actionCode = created.code
  assert.equal(String(created.assigneeName ?? ""), ASSIGNEE, `the action's assignee reads ${created.assigneeName}`)
  assert.equal(String(created.reviewerName ?? ""), REVIEWER, `the action's reviewer reads ${created.reviewerName}`)
  const findingAfter = (await api(`/v1/findings/${findingId}`)).body
  assert.ok((findingAfter.linkedActionIds ?? []).includes(actionId), "the finding does not list the new action")
  assert.equal(String(findingAfter.status), "action_created", `the finding reads ${findingAfter.status}, expected action_created`)

  step = "the register, the case file and the dashboard show it"
  await page.goto(`${BASE}/hse/actions`)
  await page.getByPlaceholder("Search ID, title, assignee...").first().fill(actionCode)
  await page.getByText(actionCode, { exact: false }).first().waitFor({ timeout: 45000 })
  await shot(page, "03-actions-register")
  await page.goto(`${BASE}/hse/actions/detail?actionId=${actionId}`)
  await page.getByText("Audit history & lifecycle log", { exact: false }).first().waitFor({ timeout: 45000 })
  const actionText = await page.locator("main").innerText().catch(() => page.locator("body").innerText())
  assert.ok(actionText.includes(findingCode), `the action case file does not show its source finding ${findingCode}`)
  assert.ok(actionText.includes(ASSIGNEE) && actionText.includes(REVIEWER), "the action case file does not name the assignee and the reviewer")
  await shot(page, "04-action-case-file")
  const overview = (await api(`/v1/dashboard/hse-overview`)).body
  assert.ok(overview.actions.total >= 1, `the dashboard reads ${overview.actions.total} actions after one was created`)

  console.log(JSON.stringify({ result: "PASS", journey: "finding-to-action", findingId, findingCode, actionId, actionCode, status: created.status, revision: created.revision ?? null, assignee: ASSIGNEE, reviewer: REVIEWER, tenantId }))
} catch (cause) {
  if (SHOTS) { try { await page.screenshot({ path: `${SHOTS}/failure.png`, fullPage: true }) } catch {} }
  console.log(JSON.stringify({ result: "FAIL", journey: "finding-to-action", failedAt: step, findingId, findingCode, actionId, actionCode, error: String(cause && cause.message ? cause.message : cause).slice(0, 500), apiErrors }))
  process.exitCode = 1
} finally {
  await browser.close()
}
