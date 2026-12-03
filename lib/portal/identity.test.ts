import test from "node:test"
import assert from "node:assert/strict"
import { resolveIdentity, canOpenArea, operatorAreaRole, type IdentityDeps, type PortalIdentity } from "./identity.ts"
import { ApiError } from "./api.ts"

const USER = "u-1"
const ownerRow = { user_id: USER, operator_role: "owner", active: true }
const member = (over: Record<string, unknown> = {}) => ({ id: USER, membershipId: "m-1", workspaceId: "t-1", role: "company_superadmin", status: "active", displayName: "Moh", ...over })

function deps(opts: { roster?: unknown; rosterError?: Error; members?: unknown; membersError?: Error; calls?: string[] }): IdentityDeps {
  return {
    rpc: async <T,>() => {
      opts.calls?.push("roster")
      if (opts.rosterError) throw opts.rosterError
      return opts.roster as T
    },
    select: async <T,>() => {
      opts.calls?.push("members")
      if (opts.membersError) throw opts.membersError
      return (opts.members ?? []) as T
    },
  }
}

test("an account that is both a platform owner and a company superadmin gets the company surfaces", async () => {
  const id = await resolveIdentity("tok", USER, deps({ roster: { rows: [ownerRow] }, members: [member()] }))
  assert.equal(id.role, "superadmin")
  assert.equal(id.tenantId, "t-1")
  assert.deepEqual(id.tenantIds, ["t-1"])
  assert.equal(id.membershipLevel, "company_superadmin")
  assert.equal(id.operatorRole, "owner")
})

test("and keeps its own platform area open at the same time", async () => {
  const id = await resolveIdentity("tok", USER, deps({ roster: { rows: [ownerRow] }, members: [member()] }))
  assert.equal(operatorAreaRole(id), "owner")
  assert.equal(canOpenArea(id, ["admin", "employee", "superadmin"]), true, "company Forms area")
  assert.equal(canOpenArea(id, ["owner", "subowner"]), true, "its own platform area")
  assert.equal(canOpenArea(id, ["subowner"]), false, "not the sub-owner area")
})

test("a sub-owner who is also a company admin keeps the admin surfaces and the sub-owner area", async () => {
  const id = await resolveIdentity("tok", USER, deps({
    roster: { rows: [{ user_id: USER, operator_role: "subowner", active: true }] },
    members: [member({ role: "company_admin", workspaceId: "t-2" })],
  }))
  assert.equal(id.role, "admin")
  assert.equal(id.tenantId, "t-2")
  assert.equal(operatorAreaRole(id), "subowner")
  assert.equal(canOpenArea(id, ["admin", "employee", "superadmin"]), true)
  assert.equal(canOpenArea(id, ["owner", "subowner"]), true)
})

test("a platform operator with no company membership is unchanged", async () => {
  const id = await resolveIdentity("tok", USER, deps({ roster: { rows: [ownerRow] }, members: [] }))
  assert.equal(id.role, "owner")
  assert.equal(id.operatorRole, "owner")
  assert.equal(id.tenantId, undefined)
  assert.deepEqual(id.tenantIds, [])
  assert.equal(canOpenArea(id, ["owner", "subowner"]), true)
  assert.equal(canOpenArea(id, ["admin", "employee", "superadmin"]), false)
})

test("a plain company superadmin is unchanged and gets no platform area", async () => {
  const id = await resolveIdentity("tok", USER, deps({ rosterError: new ApiError(403, "forbidden"), members: [member()] }))
  assert.equal(id.role, "superadmin")
  assert.equal(id.tenantId, "t-1")
  assert.equal(id.operatorRole, undefined)
  assert.equal(operatorAreaRole(id), null)
  assert.equal(canOpenArea(id, ["admin", "employee", "superadmin"]), true)
  assert.equal(canOpenArea(id, ["owner", "subowner"]), false)
})

test("an inactive operator row stays no access and never reads memberships", async () => {
  const calls: string[] = []
  const id = await resolveIdentity("tok", USER, deps({ roster: { rows: [{ ...ownerRow, active: false }] }, members: [member()], calls }))
  assert.equal(id.role, "employee")
  assert.equal(id.operatorRole, "inactive")
  assert.deepEqual(id.tenantIds, [])
  assert.deepEqual(calls, ["roster"])
})

test("an operator whose membership is suspended keeps the platform area only", async () => {
  const id = await resolveIdentity("tok", USER, deps({ roster: { rows: [ownerRow] }, members: [member({ status: "suspended" })] }))
  assert.equal(id.role, "owner")
  assert.equal(id.tenantId, undefined)
  assert.equal(operatorAreaRole(id), "owner")
})

test("an operator keeps its platform area even when the membership read fails", async () => {
  const id = await resolveIdentity("tok", USER, deps({ roster: { rows: [ownerRow] }, membersError: new ApiError(500, "boom") }))
  assert.equal(id.role, "owner")
  assert.equal(operatorAreaRole(id), "owner")
})

test("a membership read failure for a plain member still surfaces", async () => {
  await assert.rejects(
    resolveIdentity("tok", USER, deps({ rosterError: new ApiError(403, "forbidden"), membersError: new ApiError(500, "boom") })),
    (e: unknown) => e instanceof ApiError && e.message === "boom",
  )
})

test("the older identity shape (no operatorRole) still opens the area its role names", () => {
  const legacy: PortalIdentity = { role: "employee", tenantIds: ["t-1"], tenantId: "t-1" }
  assert.equal(operatorAreaRole(legacy), null)
  assert.equal(canOpenArea(legacy, ["admin", "employee", "superadmin"]), true)
  assert.equal(canOpenArea(legacy, ["owner"]), false)
})
