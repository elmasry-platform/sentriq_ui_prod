import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import { registerHooks } from "node:module"
import { dirname, resolve } from "node:path"
import test from "node:test"
import { fileURLToPath, pathToFileURL } from "node:url"
import { ApiError } from "./api.ts"
import { canOpenArea, operatorAreaRole, resolveIdentity, type IdentityDeps, type PortalIdentity } from "./identity.ts"

let cachedResolveIdentity: (typeof import("./identity.ts"))["resolveIdentity"] | null = null

async function getResolveIdentity() {
  if (cachedResolveIdentity) return cachedResolveIdentity
  const hook = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (
        context.parentURL?.startsWith("file:") &&
        !context.parentURL.includes("/node_modules/") &&
        (specifier.startsWith("./") || specifier.startsWith("../"))
      ) {
        const base = dirname(fileURLToPath(context.parentURL))
        const target = resolve(base, specifier)
        if (!existsSync(target)) {
          for (const ext of [".ts", ".tsx", ".mjs", ".js"]) {
            if (existsSync(target + ext)) return nextResolve(pathToFileURL(target + ext).href, context)
          }
        }
      }
      return nextResolve(specifier, context)
    },
  })
  try {
    const mod = await import("./identity.ts")
    cachedResolveIdentity = mod.resolveIdentity
    return cachedResolveIdentity
  } finally {
    hook.deregister()
  }
}

const realFetch = globalThis.fetch

function mockFetch(handler: (url: string) => Response | Promise<Response>) {
  const urls: string[] = []
  globalThis.fetch = (async (url: unknown) => {
    const s = String(url)
    urls.push(s)
    return handler(s)
  }) as typeof fetch
  return urls
}

test("active platform owner and subowner resolve from platform_operator_roster and keep their platform area when the company read finds nothing", async () => {
  try {
    const urlsOwner = mockFetch((u) => {
      if (u.includes("/rpc/platform_operator_roster")) {
        return new Response(JSON.stringify([{ user_id: "u1", operator_role: "owner", active: true }]), { status: 200 })
      }
      return new Response(JSON.stringify([]), { status: 200 })
    })
    assert.deepEqual(await (await getResolveIdentity())("tok", "u1"), {
      role: "owner",
      operatorRole: "owner",
      tenantIds: [],
    })
    assert.match(urlsOwner[0], /\/rest\/v1\/rpc\/platform_operator_roster$/)

    const urlsSub = mockFetch((u) => {
      if (u.includes("/rpc/platform_operator_roster")) {
        return new Response(JSON.stringify({ rows: [{ user_id: "u2", operator_role: "subowner", active: true }] }), { status: 200 })
      }
      return new Response(JSON.stringify([]), { status: 200 })
    })
    assert.deepEqual(await (await getResolveIdentity())("tok", "u2"), {
      role: "subowner",
      operatorRole: "subowner",
      tenantIds: [],
    })
    assert.match(urlsSub[0], /\/rest\/v1\/rpc\/platform_operator_roster$/)
  } finally {
    globalThis.fetch = realFetch
  }
})

test("inactive operator resolves with operatorRole inactive and does not query v_memberships", async () => {
  try {
    const urls = mockFetch(() =>
      new Response(JSON.stringify([{ user_id: "u-inact", operator_role: "subowner", active: false }]), { status: 200 }),
    )
    assert.deepEqual(await (await getResolveIdentity())("tok", "u-inact"), {
      role: "employee",
      operatorRole: "inactive",
      tenantIds: [],
    })
    assert.equal(urls.length, 1)
  } finally {
    globalThis.fetch = realFetch
  }
})

test("non-403 failure from platform_operator_roster is rethrown instead of falling through", async () => {
  try {
    const resolveIdentity = await getResolveIdentity()
    mockFetch(() => new Response(JSON.stringify({ message: "JWT expired" }), { status: 401 }))
    await assert.rejects(
      () => resolveIdentity("tok", "u1"),
      (e) => e instanceof ApiError && e.status === 401 && e.message === "request_failed_401",
    )
  } finally {
    globalThis.fetch = realFetch
  }
})

test("403 on operator roster falls through to v_memberships; multi-company active memberships deduplicate by workspace with highest role", async () => {
  const rows = [
    { id: "u1", membershipId: "m-w1-emp", workspaceId: "w1", role: "employee", status: "active", displayName: "Alpha Co" },
    { id: "u1", membershipId: "m-w1-adm", workspaceId: "w1", role: "company_admin", status: "active", displayName: "Alpha Co" },
    { id: "u1", membershipId: "m-w2-sup", workspaceId: "w2", role: "company_superadmin", status: "active", displayName: "Beta Co" },
    { id: "u1", membershipId: "m-w3-end", workspaceId: "w3", role: "company_superadmin", status: "ended", displayName: "Ended Co" },
  ]
  try {
    const urls = mockFetch((u) => {
      if (u.includes("/rpc/platform_operator_roster")) {
        return new Response(JSON.stringify({ code: "forbidden" }), { status: 403 })
      }
      if (u.includes("/rest/v1/v_memberships")) {
        return new Response(JSON.stringify(rows), { status: 200 })
      }
      throw new Error(`Unexpected URL: ${u}`)
    })

    const resolved = await (await getResolveIdentity())("tok", "u1")
    assert.equal(urls.length, 2)
    assert.match(urls[1], /id=eq\.u1/)
    assert.deepEqual(resolved.memberships, [
      { tenantId: "w1", membershipId: "m-w1-adm", role: "admin", membershipLevel: "company_admin", displayName: "Alpha Co" },
      { tenantId: "w2", membershipId: "m-w2-sup", role: "superadmin", membershipLevel: "company_superadmin", displayName: "Beta Co" },
    ])
    assert.deepEqual(resolved.tenantIds, ["w1", "w2"])
    assert.equal(resolved.tenantId, "w2")
    assert.equal(resolved.membershipId, "m-w2-sup")
    assert.equal(resolved.role, "superadmin")
    assert.equal(resolved.membershipLevel, "company_superadmin")
    assert.equal(resolved.membershipStatus, "active")

    const preferred = await (await getResolveIdentity())("tok", "u1", "w1")
    assert.equal(preferred.tenantId, "w1")
    assert.equal(preferred.membershipId, "m-w1-adm")
    assert.equal(preferred.role, "admin")
    assert.equal(preferred.membershipLevel, "company_admin")
    assert.equal(preferred.displayName, "Alpha Co")

    const unknownFallback = await (await getResolveIdentity())("tok", "u1", "unknown-tenant")
    assert.equal(unknownFallback.tenantId, "w2")
    assert.equal(unknownFallback.membershipId, "m-w2-sup")
    assert.equal(unknownFallback.role, "superadmin")

    const inactiveFallback = await (await getResolveIdentity())("tok", "u1", "w3")
    assert.equal(inactiveFallback.tenantId, "w2")
    assert.equal(inactiveFallback.membershipId, "m-w2-sup")
  } finally {
    globalThis.fetch = realFetch
  }
})

test("suspended-only and empty memberships return suspended and none statuses", async () => {
  try {
    mockFetch((u) => {
      if (u.includes("/rpc/platform_operator_roster")) return new Response(JSON.stringify({ code: "forbidden" }), { status: 403 })
      return new Response(
        JSON.stringify([{ id: "u1", membershipId: "m-s", workspaceId: "w-susp", role: "company_admin", status: "suspended", displayName: "Suspended Co" }]),
        { status: 200 },
      )
    })
    assert.deepEqual(await (await getResolveIdentity())("tok", "u1"), {
      role: "employee",
      tenantId: "w-susp",
      tenantIds: [],
      membershipStatus: "suspended",
      displayName: "Suspended Co",
    })

    mockFetch((u) => {
      if (u.includes("/rpc/platform_operator_roster")) return new Response(JSON.stringify({ code: "forbidden" }), { status: 403 })
      return new Response(JSON.stringify([]), { status: 200 })
    })
    assert.deepEqual(await (await getResolveIdentity())("tok", "u1"), {
      role: "employee",
      tenantIds: [],
      membershipStatus: "none",
    })
  } finally {
    globalThis.fetch = realFetch
  }
})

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
  const id = await resolveIdentity("tok", USER, undefined, deps({ roster: { rows: [ownerRow] }, members: [member()] }))
  assert.equal(id.role, "superadmin")
  assert.equal(id.tenantId, "t-1")
  assert.deepEqual(id.tenantIds, ["t-1"])
  assert.equal(id.membershipLevel, "company_superadmin")
  assert.equal(id.operatorRole, "owner")
})

test("and keeps its own platform area open at the same time", async () => {
  const id = await resolveIdentity("tok", USER, undefined, deps({ roster: { rows: [ownerRow] }, members: [member()] }))
  assert.equal(operatorAreaRole(id), "owner")
  assert.equal(canOpenArea(id, ["admin", "employee", "superadmin"]), true, "company Forms area")
  assert.equal(canOpenArea(id, ["owner", "subowner"]), true, "its own platform area")
  assert.equal(canOpenArea(id, ["subowner"]), false, "not the sub-owner area")
})

test("a sub-owner who is also a company admin keeps the admin surfaces and the sub-owner area", async () => {
  const id = await resolveIdentity("tok", USER, undefined, deps({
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
  const id = await resolveIdentity("tok", USER, undefined, deps({ roster: { rows: [ownerRow] }, members: [] }))
  assert.equal(id.role, "owner")
  assert.equal(id.operatorRole, "owner")
  assert.equal(id.tenantId, undefined)
  assert.deepEqual(id.tenantIds, [])
  assert.equal(canOpenArea(id, ["owner", "subowner"]), true)
  assert.equal(canOpenArea(id, ["admin", "employee", "superadmin"]), false)
})

test("a plain company superadmin is unchanged and gets no platform area", async () => {
  const id = await resolveIdentity("tok", USER, undefined, deps({ rosterError: new ApiError(403, "forbidden"), members: [member()] }))
  assert.equal(id.role, "superadmin")
  assert.equal(id.tenantId, "t-1")
  assert.equal(id.operatorRole, undefined)
  assert.equal(operatorAreaRole(id), null)
  assert.equal(canOpenArea(id, ["admin", "employee", "superadmin"]), true)
  assert.equal(canOpenArea(id, ["owner", "subowner"]), false)
})

test("an inactive operator row stays no access and never reads memberships", async () => {
  const calls: string[] = []
  const id = await resolveIdentity("tok", USER, undefined, deps({ roster: { rows: [{ ...ownerRow, active: false }] }, members: [member()], calls }))
  assert.equal(id.role, "employee")
  assert.equal(id.operatorRole, "inactive")
  assert.deepEqual(id.tenantIds, [])
  assert.deepEqual(calls, ["roster"])
})

test("an operator whose membership is suspended keeps the platform area only", async () => {
  const id = await resolveIdentity("tok", USER, undefined, deps({ roster: { rows: [ownerRow] }, members: [member({ status: "suspended" })] }))
  assert.equal(id.role, "owner")
  assert.equal(id.tenantId, undefined)
  assert.equal(operatorAreaRole(id), "owner")
})

test("an operator keeps its platform area even when the membership read fails", async () => {
  const id = await resolveIdentity("tok", USER, undefined, deps({ roster: { rows: [ownerRow] }, membersError: new ApiError(500, "boom") }))
  assert.equal(id.role, "owner")
  assert.equal(operatorAreaRole(id), "owner")
})

test("a membership read failure for a plain member still surfaces", async () => {
  await assert.rejects(
    resolveIdentity("tok", USER, undefined, deps({ rosterError: new ApiError(403, "forbidden"), membersError: new ApiError(500, "boom") })),
    (e: unknown) => e instanceof ApiError && e.message === "boom",
  )
})

test("the older identity shape (no operatorRole) still opens the area its role names", () => {
  const legacy: PortalIdentity = { role: "employee", tenantIds: ["t-1"], tenantId: "t-1" }
  assert.equal(operatorAreaRole(legacy), null)
  assert.equal(canOpenArea(legacy, ["admin", "employee", "superadmin"]), true)
  assert.equal(canOpenArea(legacy, ["owner"]), false)
})
