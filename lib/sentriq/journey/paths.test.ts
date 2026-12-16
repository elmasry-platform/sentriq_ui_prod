import test from "node:test"
import assert from "node:assert/strict"

import { companyEntitlementPath, companyExceptionsPath, encodeSegment, invitationStatusPath, operatorStatusPath } from "./paths.ts"

test("an email survives the path: the @ and the + are encoded once", () => {
  assert.equal(encodeSegment("ops+oncall@example.com"), "ops%2Boncall%40example.com")
  assert.equal(operatorStatusPath("ops+oncall@example.com"), "/v1/platform/operators/ops%2Boncall%40example.com/status")
  assert.equal(invitationStatusPath("ops@example.com"), "/v1/platform/invitations/ops%40example.com")
})

test("a dotted module key stays readable and is still encoded", () => {
  assert.equal(companyEntitlementPath("c1", "inspections.create"), "/v1/platform/companies/c1/entitlements/inspections.create")
  // A key with a slash must not become a second path segment.
  assert.equal(companyEntitlementPath("c1", "hse/core"), "/v1/platform/companies/c1/entitlements/hse%2Fcore")
})

test("an id is passed through unchanged, and whitespace is trimmed", () => {
  assert.equal(companyEntitlementPath(" 3f6a1c2e-0000-4000-8000-000000000001 ", " 9c1e "), "/v1/platform/companies/3f6a1c2e-0000-4000-8000-000000000001/entitlements/9c1e")
})

test("the exception beneficiary is not a segment: it has its own body field", () => {
  assert.equal(companyExceptionsPath("c1"), "/v1/platform/companies/c1/exceptions")
})
