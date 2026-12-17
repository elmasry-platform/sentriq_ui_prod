import test from "node:test"
import assert from "node:assert/strict"

import { isPlatformOperator, workspaceWithoutCompany } from "./entry.ts"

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
