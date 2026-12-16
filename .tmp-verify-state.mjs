// Prove a captured storage state really restores the intended session against the deployed UI.
// Usage: node verify-state.mjs <state.json> [expectedEmail]
import { chromium } from "playwright-core"
import fs from "node:fs"

const statePath = process.argv[2]
const expected = process.argv[3] || ""
const state = JSON.parse(fs.readFileSync(statePath, "utf8"))

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
  args: ["--no-sandbox"],
})
const ctx = await browser.newContext({ storageState: state, viewport: { width: 1440, height: 950 } })
const page = await ctx.newPage()
await page.goto("https://sentriq-staging-ui.pages.dev/portal", { waitUntil: "domcontentloaded" })
await page.waitForTimeout(4000)

const identity = await page.evaluate(async () => {
  const key = Object.keys(localStorage).find((k) => k.includes("auth-token"))
  if (!key) return { error: "no auth token in storage" }
  const s = JSON.parse(localStorage.getItem(key))
  const r = await fetch("https://sentriq-backend-staging.vercel.app/v1/me", {
    headers: { authorization: "Bearer " + s.access_token },
  })
  return { status: r.status, me: await r.json() }
})

const url = page.url()
const title = await page.title()
console.log(JSON.stringify({ url, title, identity }, null, 2))
const email = identity.me && identity.me.email
const ok = identity.status === 200 && (!expected || email === expected)
console.log(ok ? "STATE_OK" : "STATE_BAD")
await browser.close()
process.exit(ok ? 0 : 1)
