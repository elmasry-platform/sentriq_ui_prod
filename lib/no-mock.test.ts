import test from "node:test"
import assert from "node:assert/strict"
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"

// This repo has no mock data path: no /app or /demo screens, no mock services, no repositories that keep data in the browser.
const walk = (d: string, out: string[] = []): string[] => { for (const n of readdirSync(d)) { const p = join(d, n); statSync(p).isDirectory() ? walk(p, out) : out.push(p) } return out }
const root = new URL("..", import.meta.url).pathname
const files = ["app", "components", "lib"].flatMap((d) => walk(join(root, d))).filter((f) => /\.(tsx?|mjs)$/.test(f) && !f.endsWith(".test.ts"))
test("no mock service, repository or browser data store in the source", () => {
  const bad = /mockSentriq|mock-data|formRepository|inspectionRepository|actionRepository|LocalFormRepository|indexedDB/
  const hits = files.filter((f) => bad.test(readFileSync(f, "utf8"))).map((f) => f.slice(root.length))
  assert.deepEqual(hits, [])
})
test("the only localStorage use is the language choice", () => {
  // A call or property read, not the bare word: the approved bilingual copy
  // contains the sentence "…simulated locally in browser localStorage (key:
  // sentriq_enterprise_prototype_v2)…", which is review-utility wording that
  // must never render, not a data store this app uses.
  // A use is a property read or a method call on localStorage, never the bare
  // word: the approved bilingual copy carries the review sentence "…simulated
  // locally in browser localStorage (key: sentriq_enterprise_prototype_v2)…",
  // which is prototype wording that must never render, not a store this app uses.
  const hits = files
    .filter((f) => /window\.localStorage|localStorage\s*\.\s*\w+/.test(readFileSync(f, "utf8")))
    .map((f) => f.slice(root.length))
    .sort()
  assert.deepEqual(hits, ["app/layout.tsx", "lib/portal/i18n.tsx", "lib/sentriq/language.ts"])
})
test("no /app or /demo routes", () => {
  const dirs = readdirSync(join(root, "app"))
  for (const d of ["app", "demo", "demo-fixture", "login"]) assert.equal(dirs.includes(d), false, d)
})
