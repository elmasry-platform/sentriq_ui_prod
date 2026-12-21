import test from "node:test"
import assert from "node:assert/strict"

import { visibleGroups, WORKSPACE_GROUPS } from "./nav.ts"

const labels = (workspace: "platform" | "company" | "hse", held: string[]) =>
  visibleGroups(workspace, (key) => held.includes(key))
    .flatMap((group) => group.items.map((item) => item.label))

test("a company_admin without core.entitlements.read is not offered Module Availability", () => {
  // Mona's envelope on staging: company capabilities, no entitlement read. The screen 403s, so the nav must not offer it.
  const shown = labels("company", ["accessCompanyWorkspace", "viewPeople"])
  assert.equal(shown.includes("Module Availability"), false)
  assert.equal(shown.includes("Company Access"), true)
})

test("a company superadmin with core.entitlements.read still gets the entry", () => {
  assert.equal(labels("company", ["viewCompanyEntitlements"]).includes("Module Availability"), true)
})

test("an empty envelope leaves only the items with no requirement", () => {
  const all = WORKSPACE_GROUPS.company.flatMap((group) => group.items)
  const shown = labels("company", [])
  assert.equal(shown.length, all.filter((item) => !item.requires).length)
})

test("workspaces with no requirement anywhere are untouched", () => {
  assert.equal(labels("hse", []).length, WORKSPACE_GROUPS.hse.flatMap((g) => g.items).length)
  assert.equal(labels("platform", []).length, WORKSPACE_GROUPS.platform.flatMap((g) => g.items).length)
})
