import test from "node:test"
import assert from "node:assert/strict"
import {
  mayWorkAction,
  mayWorkActionByOwner,
  resolveActionCloseAccess,
  resolveActionCreateAccess,
  resolveActionManageAccess,
  resolveActionWorkAccess,
  type AuthorizeFn,
} from "./actions-gate.ts"

test("resolveActionCreateAccess grants create to delegated user and respects per-site and explicit deny", async () => {
  const calls: Array<{ key: string; action: string; siteId?: string }> = []
  const auth: AuthorizeFn = async (_tok, _tenant, key, action, siteId) => {
    calls.push({ key, action, siteId })
    // Even if caller is superadmin, explicit deny at site-b must hide create button on site-b while delegated employee gets site-a.
    return siteId === "site-a"
  }

  const result = await resolveActionCreateAccess(auth, "tok", "tenant-1", ["site-a", "site-b", "site-a", ""])
  assert.deepEqual(result, { "site-a": true, "site-b": false })
  assert.equal(calls.length, 2)
  assert.deepEqual(calls[0], { key: "hse.actions.manage", action: "write", siteId: "site-a" })
  assert.deepEqual(calls[1], { key: "hse.actions.manage", action: "write", siteId: "site-b" })
})

test("resolveActionCreateAccess fails closed on authorize error or missing credentials", async () => {
  const throwingAuth: AuthorizeFn = async () => {
    throw new Error("network_down")
  }
  assert.deepEqual(await resolveActionCreateAccess(throwingAuth, "tok", "tenant-1", ["site-a"]), { "site-a": false })
  assert.deepEqual(await resolveActionCreateAccess(throwingAuth, "", "tenant-1", ["site-a"]), {})
  assert.deepEqual(await resolveActionCreateAccess(throwingAuth, "tok", "", ["site-a"]), {})
})

test("resolveActionCloseAccess grants on close_review without extra call, falls back to manage, and fails closed", async () => {
  const keys1: string[] = []
  const allowCloseReview: AuthorizeFn = async (_tok, _tenant, key) => {
    keys1.push(key)
    return key === "hse.actions.close_review"
  }
  assert.equal(await resolveActionCloseAccess(allowCloseReview, "tok", "tenant-1", "site-a"), true)
  assert.deepEqual(keys1, ["hse.actions.close_review"])

  const keys2: string[] = []
  const allowManageOnly: AuthorizeFn = async (_tok, _tenant, key, action, siteId) => {
    keys2.push(`${key}:${action}:${siteId ?? ""}`)
    return key === "hse.actions.manage"
  }
  assert.equal(await resolveActionCloseAccess(allowManageOnly, "tok", "tenant-1", "site-a"), true)
  assert.deepEqual(keys2, ["hse.actions.close_review:write:site-a", "hse.actions.manage:write:site-a"])

  const denyAll: AuthorizeFn = async () => false
  assert.equal(await resolveActionCloseAccess(denyAll, "tok", "tenant-1", "site-a"), false)

  const throwCloseReview: AuthorizeFn = async () => {
    throw new Error("timeout")
  }
  assert.equal(await resolveActionCloseAccess(throwCloseReview, "tok", "tenant-1", "site-a"), false)
})

test("mayWorkAction and mayWorkActionByOwner enforce assignee ownership strictly", () => {
  assert.equal(mayWorkAction("user-1", "user-1"), true)
  assert.equal(mayWorkAction("user-2", "user-1"), false)
  assert.equal(mayWorkAction(null, "user-1"), false)

  assert.equal(mayWorkActionByOwner("mem-1", "mem-1", "user-2", "user-1"), true)
  assert.equal(mayWorkActionByOwner("mem-2", "mem-1", "user-1", "user-1"), false)
  assert.equal(mayWorkActionByOwner(null, "mem-1", "user-1", "user-1"), true)
})

test("resolveActionWorkAccess asks for update_assigned at the action's site and fails closed", async () => {
  const calls: Array<{ key: string; action: string; siteId?: string }> = []
  const allow: AuthorizeFn = async (_tok, _tenant, key, action, siteId) => {
    calls.push({ key, action, siteId })
    return key === "hse.actions.update_assigned"
  }
  assert.equal(await resolveActionWorkAccess(allow, "tok", "tenant-1", "site-a"), true)
  assert.deepEqual(calls, [{ key: "hse.actions.update_assigned", action: "write", siteId: "site-a" }])

  const deny: AuthorizeFn = async () => false
  assert.equal(await resolveActionWorkAccess(deny, "tok", "tenant-1", "site-a"), false)

  const throwing: AuthorizeFn = async () => {
    throw new Error("network_down")
  }
  assert.equal(await resolveActionWorkAccess(throwing, "tok", "tenant-1", "site-a"), false)
  assert.equal(await resolveActionWorkAccess(allow, "", "tenant-1", "site-a"), false)
  assert.equal(await resolveActionWorkAccess(allow, "tok", "", "site-a"), false)

  // No site on the action: the query goes out unscoped rather than being skipped.
  assert.equal(await resolveActionWorkAccess(allow, "tok", "tenant-1", null), true)
  assert.deepEqual(calls[1], { key: "hse.actions.update_assigned", action: "write", siteId: undefined })
})

test("resolveActionManageAccess asks for hse.actions.manage at the action's site and fails closed", async () => {
  const calls: Array<{ key: string; action: string; siteId?: string }> = []
  const auth: AuthorizeFn = async (_tok, _tenant, key, action, siteId) => {
    calls.push({ key, action, siteId })
    return siteId === "site-a"
  }
  assert.equal(await resolveActionManageAccess(auth, "tok", "tenant-1", "site-a"), true)
  assert.equal(await resolveActionManageAccess(auth, "tok", "tenant-1", "site-b"), false)
  assert.deepEqual(calls[0], { key: "hse.actions.manage", action: "write", siteId: "site-a" })

  const throwing: AuthorizeFn = async () => {
    throw new Error("network_down")
  }
  assert.equal(await resolveActionManageAccess(throwing, "tok", "tenant-1", "site-a"), false)
  assert.equal(await resolveActionManageAccess(throwing, "", "tenant-1", "site-a"), false)
  assert.equal(await resolveActionManageAccess(throwing, "tok", "", "site-a"), false)
})
