import test from "node:test"
import assert from "node:assert/strict"
import { createBackendClient, type ClientFetch } from "./client.ts"

type Step = { status: number; body?: unknown; headers?: Record<string, string> } | "throw"
function mk(steps: Step[], token: string | null = "tok") {
  const calls: { url: string; init: Parameters<ClientFetch>[1] }[] = [], sleeps: number[] = []
  const fetchImpl: ClientFetch = async (url, init) => {
    calls.push({ url, init }); const s = steps.shift()!
    if (s === "throw") throw new Error("network")
    return { status: s.status, headers: { get: (n) => s.headers?.[n.toLowerCase()] ?? null }, text: async () => (s.body === undefined ? "" : JSON.stringify(s.body)) }
  }
  return { client: createBackendClient({ baseUrl: "https://be.test/", getToken: () => token, fetchImpl, sleep: async (ms) => { sleeps.push(ms) } }), calls, sleeps }
}

test("sends the bearer token, JSON, no cookies; health sends no token", async () => {
  const m = mk([{ status: 200, body: [] }, { status: 200, body: { ok: true } }])
  const r = await m.client.listInspections({ status: "draft", empty: "" })
  assert.equal(r.ok, true)
  assert.equal(m.calls[0].url, "https://be.test/v1/inspections?status=draft")
  assert.equal(m.calls[0].init.headers.authorization, "Bearer tok")
  await m.client.health()
  assert.equal(m.calls[1].init.headers.authorization, undefined)
})
test("no token: stops as auth, makes no call", async () => {
  const m = mk([], null); const r = await m.client.getInspection("a")
  assert.deepEqual(r, { ok: false, kind: "auth", status: 401, code: "http_401", retryAfterMs: 0 }); assert.equal(m.calls.length, 0)
})
test("401 has no code: key on the status", async () => {
  const m = mk([{ status: 401, body: { statusCode: 401, message: "invalid_or_expired_token" } }]); const r = await m.client.getInspection("a")
  assert.ok(!r.ok && r.kind === "auth" && r.code === "http_401")
})
test("409 is rejected with its code and never retried", async () => {
  const m = mk([{ status: 409, body: { statusCode: 409, code: "inspection_revision_conflict" } }]); const r = await m.client.review("i", { expectedRevision: 1, decision: "approve" })
  assert.ok(!r.ok && r.kind === "rejected" && r.code === "inspection_revision_conflict"); assert.equal(m.calls.length, 1)
})
test("503 busy_retry waits Retry-After and tries ONCE more; second answer is returned", async () => {
  const m = mk([{ status: 503, body: { code: "busy_retry" }, headers: { "retry-after": "1" } }, { status: 200, body: [] }]); const r = await m.client.listInspections()
  assert.equal(r.ok, true); assert.deepEqual(m.sleeps, [1000]); assert.equal(m.calls.length, 2)
  const n = mk([{ status: 503, body: { code: "busy_retry" } }, { status: 503, body: { code: "busy_retry" } }]); const r2 = await n.client.listInspections()
  assert.ok(!r2.ok && r2.kind === "retry_later"); assert.equal(n.calls.length, 2)
})
test("429 is retry_later (never auto-retried); sync_log_cap_reached keeps its code and 60 s", async () => {
  const m = mk([{ status: 429, body: { code: "sync_log_cap_reached" }, headers: { "retry-after": "60" } }]); const r = await m.client.sync({ tenantId: "t", ops: [] })
  assert.ok(!r.ok && r.kind === "retry_later" && r.code === "sync_log_cap_reached" && r.retryAfterMs === 60000 && m.calls.length === 1)
  const n = mk([{ status: 429 }]); const r2 = await n.client.listInspections(); assert.ok(!r2.ok && r2.code === "rate_limited")
})
test("413 payload_too_large, 422 evidence code, 502 database_error", async () => {
  assert.ok(await (async () => { const r = await mk([{ status: 413, body: { code: "payload_too_large" } }]).client.sync({ tenantId: "t", ops: [] }); return !r.ok && r.kind === "rejected" && r.code === "payload_too_large" })())
  assert.ok(await (async () => { const r = await mk([{ status: 422, body: { code: "evidence_inspection_full" } }]).client.discardEvidence("e", { tenantId: "t" }); return !r.ok && r.code === "evidence_inspection_full" })())
  assert.ok(await (async () => { const r = await mk([{ status: 502, body: { statusCode: 502 } }]).client.getInspection("a"); return !r.ok && r.kind === "server" && r.code === "database_error" })())
})
test("network failure is offline (stay queued), not a rejection", async () => {
  const r = await mk(["throw"]).client.listInspections(); assert.ok(!r.ok && r.kind === "offline" && r.status === 0)
})
test("204 with no body is success; ids are URL-encoded", async () => {
  const m = mk([{ status: 204 }]); const r = await m.client.discardEvidence("a/b", { tenantId: "t" })
  assert.ok(r.ok && r.status === 204); assert.equal(m.calls[0].url, "https://be.test/v1/evidence/a%2Fb/discard")
})

test("forms wrappers use the doc's verbs and paths", async () => {
  const m = mk(Array.from({ length: 6 }, () => ({ status: 200, body: {} })))
  await m.client.createForm({ tenantId: "t", title: { en: "x" }, category: "c", definition: {} })
  await m.client.saveForm("f1", { title: { en: "x" }, category: "c", definition: {}, expectedRevision: 2 })
  await m.client.approveForm("f1", { expectedRevision: 3 })
  await m.client.setFormStatus("f1", { expectedRevision: 4, status: "retired" })
  await m.client.getFormVersion("f1", 2)
  await m.client.reviewQueue({ limit: "5" })
  assert.deepEqual(m.calls.map((c) => `${c.init.method} ${c.url.replace("https://be.test", "")}`), ["POST /v1/forms", "PUT /v1/forms/f1", "POST /v1/forms/f1/approve", "POST /v1/forms/f1/status", "GET /v1/forms/f1/versions/2", "GET /v1/inspections/review-queue?limit=5"])
  assert.equal(JSON.parse(m.calls[1].init.body!).expectedRevision, 2)
})

test("evidence wrappers: intent, status, confirm, download, discard use the doc's paths and bodies", async () => {
  const m = mk(Array.from({ length: 5 }, () => ({ status: 200, body: {} })))
  await m.client.evidenceIntent({ tenantId: "t", clientEvidenceId: "c", linkedType: "inspection", linkedId: "i", fileName: "a.png", mimeType: "image/png", bytes: 5 })
  await m.client.evidenceStatus("e1", "t")
  await m.client.confirmEvidence("e1", { tenantId: "t", sha256: "ab" })
  await m.client.evidenceDownload("e1", "t")
  await m.client.discardEvidence("e1", { tenantId: "t" })
  assert.deepEqual(m.calls.map((c) => `${c.init.method} ${c.url.replace("https://be.test", "")}`), ["POST /v1/evidence/intents", "GET /v1/evidence/e1?tenantId=t", "POST /v1/evidence/e1/confirm", "GET /v1/evidence/e1/download?tenantId=t", "POST /v1/evidence/e1/discard"])
  assert.equal(JSON.parse(m.calls[0].init.body!).fileName, "a.png")
})
test("21st file and type refusals surface as rejected codes with UI text", async () => {
  const { serverErrorText } = await import("../inspections/server-error-text.ts")
  for (const code of ["evidence_inspection_full", "evidence_type_not_allowed", "unsupported_type"]) {
    const r = await mk([{ status: 422, body: { code } }]).client.evidenceIntent({ tenantId: "t", clientEvidenceId: "c", linkedType: "inspection", linkedId: "i", fileName: "a.heic", mimeType: "image/heic", bytes: 5 })
    assert.ok(!r.ok && r.kind === "rejected" && r.code === code)
    assert.notEqual(serverErrorText(code, "en"), serverErrorText("database_error", "en"), code)
  }
})

// ---- F99.40: timeout, retry safety, one Retry-After rule
function hang(opts: { timeoutMs: number }) {
  const calls: string[] = []
  const fetchImpl: ClientFetch = (url, init) => { calls.push(`${init.method} ${url}`); return new Promise((_, rej) => init.signal?.addEventListener("abort", () => rej(new Error("abort")))) }
  return { client: createBackendClient({ baseUrl: "https://be.test", getToken: () => "tok", fetchImpl, timeoutMs: opts.timeoutMs }), calls }
}
test("timeout: a hanging read returns kind timeout, retrySafe true, and is not retried", async () => {
  const m = hang({ timeoutMs: 20 }); const r = await m.client.listForms()
  assert.ok(!r.ok && r.kind === "timeout" && r.code === "timeout" && r.retrySafe === true); assert.equal(m.calls.length, 1)
})
test("timeout: sync with clientOpId on every op is retrySafe; an op without one is not", async () => {
  const a = hang({ timeoutMs: 20 }); const ra = await a.client.sync({ ops: [{ clientOpId: "11111111-1111-4111-8111-111111111111" }] } as never)
  assert.ok(!ra.ok && ra.kind === "timeout" && ra.retrySafe === true)
  const b = hang({ timeoutMs: 20 }); const rb = await b.client.sync({ ops: [{}] } as never)
  assert.ok(!rb.ok && rb.kind === "timeout" && rb.retrySafe === false)
})
test("timeout: review, confirm and discard are retrySafe false and sent exactly once", async () => {
  const m = hang({ timeoutMs: 20 })
  const r1 = await m.client.review("i1", {} as never), r2 = await m.client.confirmEvidence("e1", { tenantId: "t", sha256: "x" }), r3 = await m.client.discardEvidence("e1", {} as never)
  for (const r of [r1, r2, r3]) assert.ok(!r.ok && r.kind === "timeout" && r.retrySafe === false)
  assert.equal(m.calls.length, 3)
})
test("offline (network error) on a write is also retrySafe false and not retried", async () => {
  const m = mk(["throw", { status: 200 }]); const r = await m.client.discardEvidence("e1", {} as never)
  assert.ok(!r.ok && r.kind === "offline" && r.retrySafe === false); assert.equal(m.calls.length, 1)
})
test("a stalled body read after the headers is a timeout too", async () => {
  const fetchImpl: ClientFetch = async (_u, init) => ({ status: 200, headers: { get: () => null }, text: () => new Promise<string>((_, rej) => init.signal?.addEventListener("abort", () => rej(new Error("abort")))) })
  const c = createBackendClient({ baseUrl: "https://be.test", getToken: () => "tok", fetchImpl, timeoutMs: 20 })
  const r = await c.getForm("f1"); assert.ok(!r.ok && r.kind === "timeout")
})
test("default timeout is 20 s (passed to the abort timer)", async () => {
  const real = globalThis.setTimeout; const seen: number[] = []
  globalThis.setTimeout = ((fn: () => void, ms?: number) => { if (ms === 20000) seen.push(ms); return real(fn, ms) }) as typeof setTimeout
  try { const m = mk([{ status: 200, body: [] }]); await m.client.listForms() } finally { globalThis.setTimeout = real }
  assert.deepEqual(seen, [20000])
})
test("Retry-After: one rule, header 60 is 60000 ms in the client and in the helper, 99 is capped to 60000", async () => {
  const m = mk([{ status: 429, body: { code: "sync_log_cap_reached" }, headers: { "retry-after": "60" } }]); const r = await m.client.listForms()
  assert.ok(!r.ok && r.retryAfterMs === 60000)
  const m2 = mk([{ status: 429, headers: { "retry-after": "99" } }]); const r2 = await m2.client.listForms()
  assert.ok(!r2.ok && r2.retryAfterMs === 60000)
})

// ---- F99.41: 504 database_timeout (outcome unknown), invalid_tenant_id
const t504 = { status: 504, body: { code: "database_timeout", outcomeUnknown: true } } as const
test("504 database_timeout: a write is outcomeUnknown, retrySafe false, sent once, never a plain failure", async () => {
  const m = mk([t504, { status: 200 }]); const r = await m.client.review("i1", {} as never)
  assert.ok(!r.ok && r.kind === "timeout" && r.code === "database_timeout" && r.status === 504 && r.outcomeUnknown === true && r.retrySafe === false)
  assert.equal(m.calls.length, 1); assert.deepEqual(m.sleeps, [])
})
test("504 database_timeout: a read is retrySafe; sync with clientOpIds is retrySafe and is not resent by the client", async () => {
  const a = mk([t504]); const ra = await a.client.listForms(); assert.ok(!ra.ok && ra.retrySafe === true && ra.code === "database_timeout")
  const b = mk([t504, { status: 200, body: {} }]); const rb = await b.client.sync({ ops: [{ clientOpId: "11111111-1111-4111-8111-111111111111" }] } as never)
  assert.ok(!rb.ok && rb.retrySafe === true && rb.outcomeUnknown === true); assert.equal(b.calls.length, 1)
})
test("502 database_error and 503 busy_retry are unchanged", async () => {
  const a = mk([{ status: 502, body: { code: "database_error" } }]); const ra = await a.client.listForms(); assert.ok(!ra.ok && ra.kind === "server" && ra.code === "database_error" && ra.outcomeUnknown === undefined)
  const b = mk([{ status: 503, headers: { "retry-after": "1" } }, { status: 200, body: [] }]); const rb = await b.client.listForms(); assert.ok(rb.ok); assert.deepEqual(b.sleeps, [1000])
})
test("timeout and offline on a write are outcomeUnknown; on a read they are not", async () => {
  const a = hang({ timeoutMs: 20 }); const w = await a.client.discardEvidence("e", {} as never); assert.ok(!w.ok && w.outcomeUnknown === true)
  const b = hang({ timeoutMs: 20 }); const r = await b.client.listForms(); assert.ok(!r.ok && r.outcomeUnknown === false)
})
test("400 invalid_tenant_id is a rejected stop with that code", async () => {
  const m = mk([{ status: 400, body: { code: "invalid_tenant_id" } }]); const r = await m.client.listForms()
  assert.ok(!r.ok && r.kind === "rejected" && r.code === "invalid_tenant_id" && m.calls.length === 1)
})

test("inspection wrappers: reviews, history, findings, resubmit, reassign use exact verbs, URL-encoded IDs, and bodies", async () => {
  const m = mk(Array.from({ length: 5 }, () => ({ status: 200, body: {} })))
  await m.client.listInspectionReviews("insp/1?a")
  await m.client.listInspectionHistory("insp/1?a")
  await m.client.listInspectionFindings("insp/1?a")
  await m.client.resubmitInspection("insp/1?a", { expectedRevision: 3, reply: "Fixed item 2" })
  await m.client.reassignInspection("insp/1?a", { expectedRevision: 4, membershipId: "mem-9" })

  assert.deepEqual(
    m.calls.map((c) => `${c.init.method} ${c.url.replace("https://be.test", "")}`),
    [
      "GET /v1/inspections/insp%2F1%3Fa/reviews",
      "GET /v1/inspections/insp%2F1%3Fa/history",
      "GET /v1/inspections/insp%2F1%3Fa/findings",
      "POST /v1/inspections/insp%2F1%3Fa/resubmit",
      "POST /v1/inspections/insp%2F1%3Fa/reassign",
    ],
  )
  assert.equal(m.calls[0].init.body, undefined)
  assert.equal(m.calls[1].init.body, undefined)
  assert.equal(m.calls[2].init.body, undefined)
  assert.deepEqual(JSON.parse(m.calls[3].init.body!), { expectedRevision: 3, reply: "Fixed item 2" })
  assert.deepEqual(JSON.parse(m.calls[4].init.body!), { expectedRevision: 4, membershipId: "mem-9" })
})

test("codeFromHttp and client map codeless 400/403/404 to validation_failed, FORBIDDEN, and NOT_FOUND", async () => {
  const { codeFromHttp } = await import("../inspections/server-contract.ts")
  assert.equal(codeFromHttp(400, undefined), "validation_failed")
  assert.equal(codeFromHttp(400, {}), "validation_failed")
  assert.equal(codeFromHttp(403, undefined), "FORBIDDEN")
  assert.equal(codeFromHttp(404, undefined), "NOT_FOUND")

  const r400 = await mk([{ status: 400, body: { message: ["bad field"] } }]).client.listInspections()
  const r403 = await mk([{ status: 403, body: { message: "Forbidden resource" } }]).client.listInspections()
  const r404 = await mk([{ status: 404, body: { message: "Cannot GET" } }]).client.getInspection("i1")
  assert.ok(!r400.ok && r400.kind === "rejected" && r400.code === "validation_failed")
  assert.ok(!r403.ok && r403.kind === "rejected" && r403.code === "FORBIDDEN")
  assert.ok(!r404.ok && r404.kind === "rejected" && r404.code === "NOT_FOUND")
})


test("GET /v1/sites is a page: {items, nextCursor}, never a bare array", async () => {
  const m = mk([{ status: 200, body: { items: [{ id: "s1", name: "Plant", code: "P-1", status: "active" }], nextCursor: "c2" } }])
  const r = await m.client.listSites("t")
  assert.ok(r.ok)
  assert.deepEqual(r.data.items.map((s) => s.id), ["s1"])
  assert.equal(r.data.nextCursor, "c2")
  assert.match(m.calls[0].url, /\/v1\/sites\?tenantId=t$/)
})
test("listAllSites follows nextCursor verbatim until the last page", async () => {
  const m = mk([
    { status: 200, body: { items: [{ id: "s1", name: "A", code: "A", status: "active" }], nextCursor: "cur/2+=" } },
    { status: 200, body: { items: [{ id: "s2", name: "B", code: "B", status: "active" }], nextCursor: null } },
  ])
  const r = await m.client.listAllSites("t")
  assert.ok(r.ok)
  assert.deepEqual(r.data.map((s) => s.id), ["s1", "s2"])
  assert.match(m.calls[1].url, /cursor=cur%2F2%2B%3D/)
})
test("listAllSites keeps the sites it read when a later page fails", async () => {
  const m = mk([
    { status: 200, body: { items: [{ id: "s1", name: "A", code: "A", status: "active" }], nextCursor: "c2" } },
    { status: 500, body: { code: "internal" } },
  ])
  const r = await m.client.listAllSites("t")
  assert.ok(r.ok)
  assert.deepEqual(r.data.map((s) => s.id), ["s1"])
})
