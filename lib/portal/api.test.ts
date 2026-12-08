import test from "node:test"
import assert from "node:assert/strict"
import { rpc, select, getCapabilities, ApiError, moduleExplicitlyDisabled, PORTAL_TIMEOUT_MS, setPortalTimeoutForTest } from "./api.ts"
import { friendlyError } from "./errors.ts"
import { COPY } from "./copy.ts"

const realFetch = globalThis.fetch
const hang = () => { globalThis.fetch = ((_u: unknown, init?: RequestInit) => new Promise((_, rej) => init?.signal?.addEventListener("abort", () => rej(new Error("abort"))))) as typeof fetch }

test("the portal limit is 20 s", () => assert.equal(PORTAL_TIMEOUT_MS, 20000))
test("a hanging Supabase rpc, select and backend call end as request_timeout (no endless loader)", async () => {
  setPortalTimeoutForTest(20); hang()
  try {
    for (const call of [() => rpc("x", {}, "tok"), () => select("v_memberships", {}, "tok"), () => getCapabilities("tok", "t")]) {
      await assert.rejects(call, (e) => e instanceof ApiError && e.message === "request_timeout" && e.status === 0)
    }
  } finally { globalThis.fetch = realFetch; setPortalTimeoutForTest(PORTAL_TIMEOUT_MS) }
})
test("a network error is request_offline", async () => {
  globalThis.fetch = (async () => { throw new TypeError("net") }) as typeof fetch
  try { await assert.rejects(() => rpc("x", {}, "tok"), (e) => e instanceof ApiError && e.message === "request_offline") } finally { globalThis.fetch = realFetch }
})
test("timeout and offline have plain EN and AR text", () => {
  assert.match(friendlyError("request_timeout"), /too long/i)
  assert.match(friendlyError("request_offline"), /No connection/i)
  for (const k of ["err.timeout", "err.offline"] as const) { assert.ok(COPY.en[k].length > 5); assert.match(COPY.ar[k], /[\u0600-\u06FF]/) }
})

test("F99.41: a Backend 400 with code invalid_tenant_id becomes that code, with EN and AR text", async () => {
  globalThis.fetch = (async () => new Response(JSON.stringify({ code: "invalid_tenant_id", message: ["tenantId must be a UUID"] }), { status: 400 })) as typeof fetch
  try { await assert.rejects(() => getCapabilities("tok", "bad"), (e) => e instanceof ApiError && e.status === 400 && e.message === "invalid_tenant_id") } finally { globalThis.fetch = realFetch }
  assert.match(friendlyError("invalid_tenant_id"), /which company/i)
  assert.ok(COPY.en["err.tenant"].length > 10); assert.match(COPY.ar["err.tenant"], /[\u0600-\u06FF]/)
})
test("F99.41: a PostgREST numeric code is not used as the error code", async () => {
  globalThis.fetch = (async () => new Response(JSON.stringify({ code: "42501", message: "permission denied" }), { status: 403 })) as typeof fetch
  try { await assert.rejects(() => rpc("x", {}, "tok"), (e) => e instanceof ApiError && e.message === "permission denied") } finally { globalThis.fetch = realFetch }
})

test("getCapabilities strips trailing slashes from BACKEND_URL and URL-encodes tenantId; rpc & select URL-encode names", async () => {
  const { registerHooks } = await import("node:module")
  const prevBackend = process.env.NEXT_PUBLIC_BACKEND_URL
  const prevSupa = process.env.NEXT_PUBLIC_SUPABASE_URL
  const prevKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  process.env.NEXT_PUBLIC_BACKEND_URL = "https://backend.example///"
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supa.example///"
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key"

  const hook = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (context.parentURL?.includes("bust=slash-test") && specifier === "./supabase.ts") {
        return nextResolve("./supabase.ts?bust=slash-test", context)
      }
      return nextResolve(specifier, context)
    },
  })

  const urls: string[] = []
  globalThis.fetch = (async (url: unknown) => {
    urls.push(String(url))
    return new Response(JSON.stringify({ ok: true }), { status: 200 })
  }) as typeof fetch

  try {
    const apiPath = "./api.ts?bust=slash-test"
    const freshApi = (await import(apiPath)) as typeof import("./api.ts")
    await freshApi.getCapabilities("tok", "t/a?b=1&c=2")
    await freshApi.rpc("my/fn?x=1", { a: 1 }, "tok")
    await freshApi.select("v/memberships name", { id: "eq.u1" }, "tok")
    assert.deepEqual(urls, [
      "https://backend.example/v1/me/capabilities?tenantId=t%2Fa%3Fb%3D1%26c%3D2",
      "https://supa.example/rest/v1/rpc/my%2Ffn%3Fx%3D1",
      "https://supa.example/rest/v1/v%2Fmemberships%20name?id=eq.u1",
    ])
  } finally {
    globalThis.fetch = realFetch
    hook.deregister()
    if (prevBackend === undefined) delete process.env.NEXT_PUBLIC_BACKEND_URL
    else process.env.NEXT_PUBLIC_BACKEND_URL = prevBackend
    if (prevSupa === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL
    else process.env.NEXT_PUBLIC_SUPABASE_URL = prevSupa
    if (prevKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = prevKey
  }
})

test("authorize sends siteId when provided and omits it when absent", async () => {
  const { authorize } = await import("./api.ts")
  const bodies: Record<string, unknown>[] = []
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    bodies.push(JSON.parse(String(init?.body)))
    return new Response(JSON.stringify({ allowed: true }), { status: 200 })
  }) as typeof fetch
  try {
    assert.equal(await authorize("tok", "ten-1", "hse.inspections.create", "create"), true)
    assert.equal(await authorize("tok", "ten-1", "hse.inspections.create", "create", "site-9"), true)
    assert.deepEqual(bodies[0], { tenantId: "ten-1", permissionKey: "hse.inspections.create", action: "create" })
    assert.equal("siteId" in bodies[0], false)
    assert.deepEqual(bodies[1], { tenantId: "ten-1", permissionKey: "hse.inspections.create", action: "create", siteId: "site-9" })
  } finally { globalThis.fetch = realFetch }
})

test("codeless 401 JSON body throws ApiError(401, request_failed_401) without leaking raw message", async () => {
  globalThis.fetch = (async () => new Response(JSON.stringify({ message: "JWT expired" }), { status: 401 })) as typeof fetch
  try {
    for (const call of [
      () => rpc("x", {}, "tok"),
      () => select("v_memberships", {}, "tok"),
      () => getCapabilities("tok", "t1"),
    ]) {
      await assert.rejects(call, (e) =>
        e instanceof ApiError &&
        e.status === 401 &&
        e.message === "request_failed_401" &&
        !e.message.includes("JWT expired"),
      )
    }
  } finally { globalThis.fetch = realFetch }
})


test("moduleExplicitlyDisabled only refuses a module the backend explicitly turned off", () => {
  const caps = (entitlements: unknown) => ({ user: { id: "u" }, tenantId: "t", membership: null, entitlements }) as never
  assert.equal(moduleExplicitlyDisabled(caps([{ entitlement_kind: "module", entitlement_key: "hse", entitled: false }]), "hse"), true)
  assert.equal(moduleExplicitlyDisabled(caps([{ entitlement_kind: "module", entitlement_key: "module.hse", entitled: false }]), "hse"), true)
  assert.equal(moduleExplicitlyDisabled(caps([{ entitlement_kind: "module", entitlement_key: "hse", entitled: true }]), "hse"), false)
  assert.equal(moduleExplicitlyDisabled(caps([]), "hse"), false, "an absent row is not a refusal")
  assert.equal(moduleExplicitlyDisabled(caps(null), "hse"), false)
  assert.equal(moduleExplicitlyDisabled(null, "hse"), false)
  assert.equal(moduleExplicitlyDisabled(caps([{ entitlement_kind: "feature", entitlement_key: "hse", entitled: false }]), "hse"), false, "a feature row does not gate the module")
})
