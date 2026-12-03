import test from "node:test"
import assert from "node:assert/strict"
import { rpc, select, getCapabilities, ApiError, PORTAL_TIMEOUT_MS, setPortalTimeoutForTest } from "./api.ts"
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
