import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import { registerHooks } from "node:module"
import { dirname, resolve } from "node:path"
import test from "node:test"
import { fileURLToPath, pathToFileURL } from "node:url"
import { ApiError } from "./api.ts"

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

test("active platform owner and subowner resolve from platform_operator_roster without calling v_memberships", async () => {
  try {
    const urlsOwner = mockFetch((u) => {
      assert.match(u, /\/rest\/v1\/rpc\/platform_operator_roster$/)
      return new Response(JSON.stringify([{ user_id: "u1", operator_role: "owner", active: true }]), { status: 200 })
    })
    assert.deepEqual(await (await getResolveIdentity())("tok", "u1"), {
      role: "owner",
      operatorRole: "owner",
      tenantIds: [],
    })
    assert.equal(urlsOwner.length, 1)

    const urlsSub = mockFetch(() =>
      new Response(JSON.stringify({ rows: [{ user_id: "u2", operator_role: "subowner", active: true }] }), { status: 200 }),
    )
    assert.deepEqual(await (await getResolveIdentity())("tok", "u2"), {
      role: "subowner",
      operatorRole: "subowner",
      tenantIds: [],
    })
    assert.equal(urlsSub.length, 1)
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
