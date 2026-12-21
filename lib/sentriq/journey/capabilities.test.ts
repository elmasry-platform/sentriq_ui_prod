import test from "node:test"
import assert from "node:assert/strict"

import { can, isReadOnlyReason, mayWrite, type CapabilityEnvelope } from "./capabilities.ts"

const envelope = (rows: Array<[string, "allowed" | "denied" | "expired", string]>): CapabilityEnvelope => ({
  items: rows.map(([capabilityKey, effective, reasonKey]) => ({ capabilityKey, effective, reasonKey })),
})

test("an entered platform owner passes the workspace gate", () => {
  const caps = envelope([["core.workspace.access", "allowed", "platform_owner_read"]])
  assert.equal(can(caps, "core.workspace.access").allowed, true)
})

test("the same row never authorises a write", () => {
  const caps = envelope([
    ["core.workspace.access", "allowed", "platform_owner_read"],
    ["core.structure.manage", "allowed", "platform_owner_read"],
  ])
  const write = mayWrite(caps, "core.structure.manage")
  assert.equal(write.allowed, false)
  assert.equal(write.reasonKey, "platform_owner_read")
})

test("an ordinary allowance still authorises a write", () => {
  const caps = envelope([["core.structure.manage", "allowed", "member_grant"]])
  assert.equal(mayWrite(caps, "core.structure.manage").allowed, true)
})

test("a denied key stays denied for both questions", () => {
  const caps = envelope([["core.structure.manage", "denied", "module_not_entitled"]])
  assert.equal(can(caps, "core.structure.manage").allowed, false)
  assert.equal(mayWrite(caps, "core.structure.manage").allowed, false)
  assert.equal(mayWrite(caps, "core.structure.manage").reasonKey, "module_not_entitled")
})

test("a key the envelope does not carry fails closed", () => {
  const caps = envelope([])
  assert.equal(can(caps, "hse.inspections.start").allowed, false)
  assert.equal(mayWrite(caps, "hse.inspections.start").allowed, false)
})

test("only the platform owner reason is read-only", () => {
  assert.equal(isReadOnlyReason("platform_owner_read"), true)
  assert.equal(isReadOnlyReason("member_grant"), false)
  assert.equal(isReadOnlyReason(null), false)
})
