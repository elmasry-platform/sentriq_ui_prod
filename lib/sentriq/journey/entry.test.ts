import test from "node:test"
import assert from "node:assert/strict"

import { capabilityTenantFor, isPlatformOperator, workspaceWithoutCompany } from "./entry.ts"

test("a platform owner is an operator with no company", () => {
  assert.equal(isPlatformOperator({ platformRole: "platform_owner" }), true)
  assert.equal(workspaceWithoutCompany({ platformRole: "platform_owner" }), "/platform/overview")
})

test("a platform subowner is an operator too", () => {
  assert.equal(isPlatformOperator({ platformRole: "platform_subowner" }), true)
  assert.equal(workspaceWithoutCompany({ platformRole: "platform_subowner" }), "/platform/overview")
})

test("a company member is not an operator and is sent nowhere", () => {
  assert.equal(isPlatformOperator({ platformRole: null }), false)
  assert.equal(workspaceWithoutCompany({ platformRole: null }), null)
})

test("an identity that has not loaded yet is not an operator", () => {
  assert.equal(isPlatformOperator(null), false)
  assert.equal(isPlatformOperator(undefined), false)
  assert.equal(workspaceWithoutCompany(null), null)
})

test("an unknown role is not an operator", () => {
  assert.equal(isPlatformOperator({ platformRole: "platform_reader" }), false)
})

test("the platform workspace asks for platform capabilities, not the remembered company's", () => {
  const company = "c9c55555-2c22-437d-b285-718f02e16ead"
  // A platform operator holds no membership, so a company-scoped read could only answer capability_denied and the
  // console rendered that as "This company is not open to your account" on every platform screen.
  assert.equal(capabilityTenantFor("platform", { platformRole: "platform_owner" }, company), null)
  assert.equal(capabilityTenantFor("platform", { platformRole: "platform_subowner" }, company), null)
})

test("a non-operator keeps the company read on a platform route, so the refusal does not change", () => {
  const company = "c9c55555-2c22-437d-b285-718f02e16ead"
  assert.equal(capabilityTenantFor("platform", { platformRole: null }, company), company)
  assert.equal(capabilityTenantFor("platform", null, company), company)
})

test("every company-facing workspace stays scoped to the company, even for an operator", () => {
  const company = "c9c55555-2c22-437d-b285-718f02e16ead"
  const operator = { platformRole: "platform_owner" }
  assert.equal(capabilityTenantFor("company", operator, company), company)
  assert.equal(capabilityTenantFor("hse", operator, company), company)
})

test("no company and no operator leaves nothing to scope the read to", () => {
  assert.equal(capabilityTenantFor("platform", { platformRole: null }, null), null)
  assert.equal(capabilityTenantFor("company", { platformRole: null }, null), null)
})
import { can, CAPABILITY } from "./capabilities.ts"
import { mayEnterWorkspace } from "./nav.ts"

test("the platform gate opens on the capability /v1/me/platform-capabilities actually answers", () => {
  // The real shape of that route for the platform owner on staging: 200, one row per platform capability.
  const platformEnvelope = {
    items: [
      { capabilityKey: "platform.workspace.access", effective: "allowed" as const, reasonKey: "platform_operator" },
      { capabilityKey: "platform.operators.manage", effective: "denied" as const, reasonKey: "not_owner" },
    ],
  }
  assert.equal(can(platformEnvelope, CAPABILITY.accessPlatformWorkspace).allowed, true)
  assert.equal(mayEnterWorkspace("platform", { platform: can(platformEnvelope, CAPABILITY.accessPlatformWorkspace).allowed, company: false }), true)
})

test("a company member's envelope does not open the platform workspace", () => {
  // Mona's envelope on staging: company capabilities only, no platform key at all. Fails closed, as before.
  const companyEnvelope = {
    items: [
      { capabilityKey: "core.workspace.access", effective: "allowed" as const, reasonKey: "membership" },
      { capabilityKey: "hse.inspections.read", effective: "allowed" as const, reasonKey: "membership" },
    ],
  }
  assert.equal(can(companyEnvelope, CAPABILITY.accessPlatformWorkspace).allowed, false)
  assert.equal(mayEnterWorkspace("platform", { platform: can(companyEnvelope, CAPABILITY.accessPlatformWorkspace).allowed, company: true }), false)
})
