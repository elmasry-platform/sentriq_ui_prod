import { chromium } from "playwright-core"
import fs from "node:fs"

const statePath = process.argv[2]
const tenant = process.argv[3]
const state = JSON.parse(fs.readFileSync(statePath, "utf8"))
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] })
const ctx = await browser.newContext({ storageState: state })
const page = await ctx.newPage()
await page.goto("https://sentriq-staging-ui.pages.dev/portal", { waitUntil: "domcontentloaded" })
await page.waitForFunction(
  () => {
    const k = Object.keys(localStorage).find((x) => x.startsWith("sb-") && x.endsWith("-auth-token"))
    return !!k && !!JSON.parse(localStorage.getItem(k)).access_token
  },
  null,
  { timeout: 30000 },
)
await page.waitForTimeout(2500)
await page.waitForLoadState("domcontentloaded")
const out = await page.evaluate(async (t) => {
  const k = Object.keys(localStorage).find((x) => x.startsWith("sb-") && x.endsWith("-auth-token"))
  const tok = JSON.parse(localStorage.getItem(k)).access_token
  const API = "https://sentriq-backend-staging.vercel.app"
  const me = await fetch(API + "/v1/me", { headers: { authorization: "Bearer " + tok } }).then((r) => r.json())
  const res = {}
  for (const [key, action] of [["hse.actions.read", "read"], ["hse.actions.manage", "write"], ["hse.findings.manage", "write"], ["hse.inspections.create", "write"]]) {
    const r = await fetch(API + "/v1/authorize", {
      method: "POST",
      headers: { authorization: "Bearer " + tok, "content-type": "application/json" },
      body: JSON.stringify({ tenantId: t, permissionKey: key, action: action }),
    })
    res[key] = (await r.text()).trim()
  }
  return { me: { email: me.email, role: me.membershipRole, companyId: me.companyId }, authz: res }
}, tenant)
console.log(JSON.stringify(out, null, 2))
await browser.close()
