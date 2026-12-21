import test from "node:test"
import assert from "node:assert/strict"
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import { WORKSPACE_GROUPS } from "./nav.ts"

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..")
const app = join(root, "app")

/**
 * SPEC §3's thirty screens, and the page file that serves each one.
 *
 * A screen whose URL carries a record id keeps the id in the query string: the app
 * is a static export (Cloudflare Pages), which cannot build a dynamic segment, so
 * `/hse/findings/:findingId` ships as `/hse/findings/detail?findingId=`. The table is
 * the acceptance checklist in code form: a screen that loses its file fails here.
 */
const SCREENS: ReadonlyArray<{ id: string; url: string; file: string }> = [
  { id: "S01", url: "/signin", file: "signin/page.tsx" },
  { id: "S02", url: "/company/home", file: "company/home/page.tsx" },
  { id: "S03", url: "/company/sites", file: "company/sites/page.tsx" },
  { id: "S04", url: "/company/org-units", file: "company/org-units/page.tsx" },
  { id: "S05", url: "/company/people", file: "company/people/page.tsx" },
  { id: "S06", url: "/company/engagements", file: "company/engagements/page.tsx" },
  { id: "S07", url: "/company/access", file: "company/access/page.tsx" },
  { id: "S08", url: "/company/entitlements", file: "company/entitlements/page.tsx" },
  { id: "S09", url: "/hse/overview", file: "hse/overview/page.tsx" },
  { id: "S10", url: "/hse/library", file: "hse/library/page.tsx" },
  { id: "S11", url: "/hse/library/detail?templateId=", file: "hse/library/detail/page.tsx" },
  { id: "S12", url: "/hse/forms", file: "hse/forms/page.tsx" },
  { id: "S13", url: "/hse/forms/builder?formId=", file: "hse/forms/builder/page.tsx" },
  { id: "S14", url: "/hse/inspections", file: "hse/inspections/page.tsx" },
  { id: "S15", url: "/hse/inspections/new", file: "hse/inspections/new/page.tsx" },
  { id: "S16", url: "/hse/inspections/detail?inspectionId=", file: "hse/inspections/detail/page.tsx" },
  { id: "S17", url: "/hse/inspections/runner?inspectionId=", file: "hse/inspections/runner/page.tsx" },
  { id: "S18", url: "/hse/findings", file: "hse/findings/page.tsx" },
  { id: "S19", url: "/hse/findings/detail?findingId=", file: "hse/findings/detail/page.tsx" },
  { id: "S20", url: "/hse/actions", file: "hse/actions/page.tsx" },
  { id: "S21", url: "/hse/actions/detail?actionId=", file: "hse/actions/detail/page.tsx" },
  { id: "S22", url: "/hse/reports", file: "hse/reports/page.tsx" },
  { id: "S23", url: "/hse/hazards-risk", file: "hse/hazards-risk/page.tsx" },
  { id: "S24", url: "/hse/incidents", file: "hse/incidents/page.tsx" },
  { id: "S25", url: "/platform/overview", file: "platform/overview/page.tsx" },
  { id: "S26", url: "/platform/companies", file: "platform/companies/page.tsx" },
  { id: "S27", url: "/platform/companies/detail?companyId=", file: "platform/companies/detail/page.tsx" },
  { id: "S28", url: "/platform/operators", file: "platform/operators/page.tsx" },
  { id: "S29", url: "/platform/invitations", file: "platform/invitations/page.tsx" },
  { id: "S30", url: "/platform/access", file: "platform/access/page.tsx" },
]

function pageFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) return name === "api" ? [] : pageFiles(full)
    return name === "page.tsx" ? [full] : []
  })
}

test("all thirty SPEC screens have a page file that exports a component", () => {
  for (const screen of SCREENS) {
    const file = join(app, screen.file)
    assert.ok(existsSync(file), `${screen.id} ${screen.url} has no ${screen.file}`)
    const source = readFileSync(file, "utf8")
    assert.match(source, /export default function/, `${screen.id} ${screen.file} has no default export`)
  }
  assert.equal(SCREENS.length, 30)
})

test("no page lives in a dynamic segment: the static export cannot build one", () => {
  for (const file of pageFiles(app)) {
    const relative = file.slice(app.length + 1)
    assert.ok(!relative.split("/").some((part) => part.startsWith("[")), `${relative} is a dynamic segment`)
  }
})

test("every navigation entry points at a page that exists", () => {
  for (const [workspace, groups] of Object.entries(WORKSPACE_GROUPS)) {
    for (const group of groups) {
      for (const item of group.items) {
        const file = join(app, item.route.replace(/^\//, ""), "page.tsx")
        assert.ok(existsSync(file), `${workspace} nav "${item.label}" points at ${item.route}, which has no page`)
      }
    }
  }
})

test("the sign-in route is the real door: /signin renders the sign-in form and the retired portal is gone", () => {
  const source = readFileSync(join(app, "signin/page.tsx"), "utf8")
  // The prototype's review utility (persona cards, tenant picker) must not ship, and neither does the legacy
  // /portal/login this route used to hand over to.
  const markup = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "")
  assert.ok(!/Persona/.test(markup), "the prototype's persona cards are still here")
  assert.ok(!/redirect\(/.test(markup), "/signin still redirects instead of being the sign-in page")
  assert.match(markup, /type="password"/, "the sign-in page has no password field")
  assert.match(markup, /type="email"/, "the sign-in page has no email field")
  assert.ok(!existsSync(join(app, "portal")), "the legacy /portal route tree is still in the app")
})
