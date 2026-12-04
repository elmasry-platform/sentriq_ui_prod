import test from "node:test"
import assert from "node:assert/strict"
import { MIN_RETIRE_REASON, reasonTooShort, readCompare, versionNumbers, allowedActions, appliedAfter, cleanText, textRequired, buildFormBody, checkNewForm, definitionSummary, isOutcomeUnknown, pickTitle, statusKnown, verifyAfterUnknown } from "./backend-forms.ts"
import { createBackendClient, type ClientFetch } from "../server/client.ts"
import { SERVER_ERROR_TEXT } from "../inspections/server-error-text.ts"
import { defaultConfig } from "./domain.ts"

test("pickTitle: reader language first, then the other, then any, never empty", () => {
  assert.equal(pickTitle({ title: { en: "Fire", ar: "حريق" } }, "ar"), "حريق")
  assert.equal(pickTitle({ title: { en: "Fire" } }, "ar"), "Fire")
  assert.equal(pickTitle({ title: { fr: "Feu" } }, "en"), "Feu")
  assert.equal(pickTitle({ title: { en: "  ", ar: "" } }, "en"), "—")
  assert.equal(pickTitle({ title: undefined as never }, "en", "x"), "x")
})
test("definitionSummary reads any shape defensively", () => {
  assert.deepEqual(definitionSummary({ sections: [1, 2], questions: [1, 2, 3] }), { sections: 2, questions: 3 })
  for (const bad of [null, undefined, 5, "x", [], {}, { sections: "no" }]) assert.deepEqual(definitionSummary(bad), { sections: 0, questions: 0 })
})
test("allowedActions: each status offers only the matching buttons; clone and versions always", () => {
  const none = { edit: false, validate: false, submit: false, approve: false, returnBack: false, retire: false, unretire: false, clone: true, versions: true }
  assert.deepEqual(allowedActions({ status: "draft" }), { ...none, edit: true, validate: true, submit: true })
  assert.deepEqual(allowedActions({ status: "in_approval" }), { ...none, edit: true, approve: true, returnBack: true })
  assert.deepEqual(allowedActions({ status: "published" }), { ...none, edit: true, retire: true })
  assert.deepEqual(allowedActions({ status: "retired" }), { ...none, unretire: true })
  for (const s of ["archived", "weird"]) assert.deepEqual(allowedActions({ status: s }), { ...none, edit: true })
  assert.ok(statusKnown("in_approval") && !statusKnown("weird"))
})
test("reason text and applied checks", () => {
  assert.ok(textRequired("  ") && !textRequired(" x ") && cleanText(" x ") === "x")
  assert.ok(appliedAfter.submit({ status: "in_approval" }) && !appliedAfter.submit({ status: "draft" }) && !appliedAfter.submit({}))
  assert.ok(appliedAfter.return({ status: "draft" }) && !appliedAfter.return({ status: "in_approval" }))
  assert.ok(appliedAfter.retire({ status: "retired" }) && !appliedAfter.retire({ status: "published" }))
  assert.ok(appliedAfter.unretire({ status: "published" }) && !appliedAfter.unretire({ status: "retired" }))
})
test("client sends the new calls with exact paths and bodies; 204 and 201 {id} are ok", async () => {
  const calls: { m: string; u: string; b: unknown }[] = []
  const f: ClientFetch = async (u, init) => { calls.push({ m: String(init?.method), u: String(u), b: init?.body ? JSON.parse(String(init.body)) : undefined }); return String(u).endsWith("/clone") ? new Response(JSON.stringify({ id: "n1" }), { status: 201, headers: { "content-type": "application/json" } }) : new Response(null, { status: 204 }) }
  const c = createBackendClient({ baseUrl: "https://b.test", getToken: () => "t", fetchImpl: f })
  assert.equal((await c.submitForm("a", { expectedRevision: 2, changeNote: "n" })).ok, true)
  assert.equal((await c.returnForm("a", { expectedRevision: 3, reason: "r" })).ok, true)
  assert.equal((await c.setFormStatus("a", { expectedRevision: 4, status: "retired", reason: "old" })).ok, true)
  assert.equal((await c.setFormStatus("a", { expectedRevision: 5, status: "published" })).ok, true)
  const cl = await c.cloneForm("a", {}); assert.ok(cl.ok && cl.data?.id === "n1")
  assert.deepEqual(calls.map((x) => x.m + " " + x.u.replace("https://b.test", "")), ["POST /v1/forms/a/submit", "POST /v1/forms/a/return", "POST /v1/forms/a/status", "POST /v1/forms/a/status", "POST /v1/forms/a/clone"])
  assert.deepEqual(calls[0].b, { expectedRevision: 2, changeNote: "n" }); assert.deepEqual(calls[3].b, { expectedRevision: 5, status: "published" })
})
test("checkNewForm and buildFormBody", () => {
  assert.equal(checkNewForm({ titleEn: " ", titleAr: "", category: "x" }), "title_required")
  assert.equal(checkNewForm({ titleEn: "A", titleAr: "", category: "c".repeat(101) }), "category_too_long")
  assert.equal(checkNewForm({ titleEn: "A", titleAr: "", category: "c".repeat(100) }), null)
  const b = buildFormBody({ titleEn: " Fire drill ", titleAr: "", category: "" })
  assert.deepEqual(b.title, { en: "Fire drill" }); assert.deepEqual(b.languages, ["en"]); assert.equal(b.category, "Custom")
  const d = b.definition as Record<string, unknown>
  assert.ok(Array.isArray(d.sections) && (d.sections as unknown[]).length === 1 && Array.isArray(d.questions))
  for (const k of ["title", "category", "id", "draftId", "status", "revision", "modifiedAt", "publishedVersions"]) assert.ok(!(k in d), k)
  assert.deepEqual(buildFormBody({ titleEn: "A", titleAr: "ب", category: "C" }).languages, ["en", "ar"])
})

const ok = (data: unknown) => async () => ({ ok: true as const, status: 200, data: data as { revision?: number } })
test("verifyAfterUnknown: applied, not_applied, unknown", async () => {
  assert.equal(await verifyAfterUnknown(ok({ revision: 4 }), "f", 3, (r) => (r.revision ?? 0) > 3), "applied")
  assert.equal(await verifyAfterUnknown(ok({ revision: 3 }), "f", 3, (r) => (r.revision ?? 0) > 3), "not_applied")
  assert.equal(await verifyAfterUnknown(ok({ revision: 9, status: "x" }), "f", 3, () => false), "unknown") // changed, but not by this write as far as we can tell
  assert.equal(await verifyAfterUnknown(async () => ({ ok: false, kind: "timeout", status: 0, code: "timeout", retryAfterMs: 0 }), "f", 3, () => true), "unknown")
  assert.equal(await verifyAfterUnknown(ok(undefined), "f", 3, () => true), "unknown")
})
test("isOutcomeUnknown: timeout, offline write and 504 database_timeout; not a plain 4xx", () => {
  assert.equal(isOutcomeUnknown({ ok: false, kind: "timeout", status: 504, code: "database_timeout", retryAfterMs: 0, outcomeUnknown: true }), true)
  assert.equal(isOutcomeUnknown({ ok: false, kind: "rejected", status: 409, code: "form_revision_conflict", retryAfterMs: 0 }), false)
  assert.equal(isOutcomeUnknown({ ok: true, status: 200, data: 1 }), false)
})
test("every failure kind the screen can show has EN and AR text", () => {
  for (const code of ["timeout", "offline", "database_timeout", "http_401", "form_revision_conflict", "form_validation_failed", "invalid_tenant_id", "forbidden", "database_error"]) {
    assert.ok(SERVER_ERROR_TEXT[code]?.en && SERVER_ERROR_TEXT[code]?.ar, code)
  }
})

// Empty 2xx body (Backend: submit/return/status may answer 204 or 200 with no body). The client must treat both as success with no data.
function once(status: number, body?: string): ReturnType<typeof createBackendClient> {
  const fetchImpl: ClientFetch = async () => ({ status, headers: { get: () => null }, text: async () => body ?? "" })
  return createBackendClient({ baseUrl: "https://be.test", getToken: () => "t", fetchImpl })
}
test("empty 2xx: 204, 200 with empty text, and 200 with whitespace are all ok with data undefined", async () => {
  for (const [st, body] of [[204, undefined], [200, ""], [200, "  \n"], [202, undefined]] as const) {
    const r = await once(st, body).submitForm("f", { expectedRevision: 1, changeNote: "x" })
    assert.ok(r.ok, `${st}`); if (r.ok) assert.equal(r.data, undefined)
  }
})

test("compare: identical flag read, anything else is unreadable; version numbers newest first; compare uses from and to", async () => {
  assert.equal(readCompare({ identical: true }), "same"); assert.equal(readCompare({ identical: false }), "different")
  for (const x of [null, undefined, {}, "x", { identical: "yes" }, []]) assert.equal(readCompare(x), "unreadable")
  assert.deepEqual(versionNumbers([{ version: 1 }, { version: 3 }, { version: "2" }, {}]), [3, 1])
  let url = ""
  const c = createBackendClient({ baseUrl: "https://b.test", getToken: () => "t", fetchImpl: async (u) => { url = String(u); return new Response(JSON.stringify({ identical: true }), { status: 200, headers: { "content-type": "application/json" } }) } })
  const r = await c.compareForm("a", { from: "1", to: "2" }); assert.ok(r.ok)
  assert.equal(url, "https://b.test/v1/forms/a/compare?from=1&to=2")
})

test("language switch must not re-read the open form: failText takes the language from a ref and has no deps (REVIEW 573 item 4); the browser run kept typed input after EN to AR", async () => {
  const { readFileSync } = await import("node:fs")
  const src = readFileSync(new URL("../../components/portal/forms-real.tsx", import.meta.url), "utf8")
  assert.match(src, /langRef\.current\), \[\]\)/)
  assert.doesNotMatch(src, /failText = useCallback\([^\n]*\[lang\]/)
  assert.match(src, /export const LIST_LIMIT = 50/)
})

test("retire reason: 5 or more characters after trimming", () => {
  assert.equal(MIN_RETIRE_REASON, 5)
  assert.ok(reasonTooShort("  abcd ") && reasonTooShort("") && !reasonTooShort(" abcde "))
})

import { toBuilderForm, fromBuilderForm, questionTitleMap } from "./backend-forms.ts"
import { createQuestion } from "./domain.ts"
test("builder round trip: questions and sections go to the definition, server columns stay out", () => {
  const form = toBuilderForm({ id: "f1", title: { en: "T", ar: "" }, category: "Safety", revision: 3, definition: {} })
  assert.equal(form.id, "f1"); assert.equal(form.revision, 3); assert.equal(form.sections.length, 1)
  const q = createQuestion("short_text", form.sections[0].id); q.title.en = "Q1"
  form.questions.push(q); form.sections[0].questionIds.push(q.id)
  const body = fromBuilderForm(form, 3)
  assert.deepEqual(body.title, { en: "T" }); assert.deepEqual(body.languages, ["en"]); assert.equal(body.category, "Safety"); assert.equal(body.expectedRevision, 3)
  for (const k of ["title", "category", "id", "draftId", "status", "revision", "modifiedAt", "publishedVersions"]) assert.equal(k in body.definition, false, k)
  const back = toBuilderForm({ id: "f1", title: { en: "T", ar: "" }, category: "Safety", revision: 4, definition: body.definition })
  assert.equal(back.questions.length, 1); assert.equal(back.questions[0].title.en, "Q1"); assert.deepEqual(back.sections[0].questionIds, [q.id])
})

test("toBuilderForm fills the blocks a partial server definition is missing, so the builder cannot crash on it", () => {
  const row = {
    id: "f1", title: { en: "T" }, category: "Custom", revision: 2,
    definition: { sections: [{ id: "s1", questionIds: ["q1"] }], questions: [{ id: "q1", type: "short_text", title: { en: "Name" } }] },
  }
  const form = toBuilderForm(row as never)
  assert.equal(form.questions.length, 1)
  const q = form.questions[0]
  assert.deepEqual(q.title, { en: "Name", ar: "" })
  assert.deepEqual(q.help, { en: "", ar: "" })
  assert.deepEqual(q.validation, {})
  assert.ok(q.config && typeof q.config === "object", "config was not defaulted")
  assert.deepEqual(q.conditions, [])
  assert.deepEqual(q.scoring, { weight: 1, included: true, naAllowed: false, unknownAllowed: false, denominator: "answered" })
  assert.equal(q.sectionId, "s1")
  assert.equal(form.sections[0].id, "s1")
  assert.deepEqual(form.sections[0].description, { en: "", ar: "" })
  assert.deepEqual(form.sections[0].title, { en: "", ar: "" })
})

test("questionTitleMap resolves EN/AR with cross-language fallback and handles invalid definitions defensively", () => {
  for (const bad of [null, undefined, 42, "str", [], {}, { questions: "not-array" }]) {
    assert.deepEqual(questionTitleMap(bad, "en"), {})
    assert.deepEqual(questionTitleMap(bad, "ar"), {})
  }
  const def = {
    questions: [
      null,
      { id: "", title: { en: "Ignored" } },
      { id: "q1", title: { en: "  Fire Exit  ", ar: "مخرج الطوارئ" } },
      { id: "q2", title: { en: "Only EN" } },
      { id: "q3", title: { ar: "عربي فقط" } },
      { id: "q4", title: { fr: "Autre" } },
      { id: "q5", title: { en: "   ", ar: "" } },
    ],
  }
  assert.deepEqual(questionTitleMap(def, "en"), {
    q1: "Fire Exit",
    q2: "Only EN",
    q3: "عربي فقط",
    q4: "Autre",
  })
  assert.deepEqual(questionTitleMap(def, "ar"), {
    q1: "مخرج الطوارئ",
    q2: "Only EN",
    q3: "عربي فقط",
    q4: "Autre",
  })
})

test("toBuilderForm merges edited metadata over stale definition and defaults missing snapshot revision to 0", () => {
  const form = toBuilderForm({
    id: "f-snap",
    title: { en: "Edited EN Title", ar: "عنوان معدل" },
    category: "Operations",
    revision: undefined as never,
    definition: {
      title: { en: "Stale Title", ar: "قديم" },
      category: "OldCategory",
      status: "Published",
      revision: 99,
      sections: [],
      questions: "bad",
    },
  })
  assert.equal(form.id, "f-snap")
  assert.deepEqual(form.title, { en: "Edited EN Title", ar: "عنوان معدل" })
  assert.equal(form.category, "Operations")
  assert.equal(form.revision, 0)
  assert.equal(form.status, "Draft")
  assert.equal(form.sections.length, 1)
  assert.deepEqual(form.questions, [])
  assert.deepEqual(form.publishedVersions, [])
})

test("toBuilderForm defaults missing question scoring, conditions, validation, config, title, and help so InspectionBuilder never throws", () => {
  const form = toBuilderForm({
    id: "f-incomplete-q",
    title: { en: "Server Form", ar: "نموذج" },
    category: "Safety",
    revision: 2,
    definition: {
      sections: [{ id: "sec-1", title: { en: "Section 1", ar: "" }, description: { en: "", ar: "" }, questionIds: ["q1", "q2", "q3"] }],
      questions: [
        // Answerable question omitting scoring, conditions, validation, config, title, help, sectionId, required
        { id: "q1", type: "short_text" },
        // Instruction question omitting scoring and optional objects
        { id: "q2", type: "instruction" },
        // Partial scoring and malformed nested objects
        {
          id: "q3",
          type: "boolean",
          required: true,
          title: null,
          help: "bad",
          validation: [],
          config: null,
          conditions: "bad",
          scoring: { weight: 3, passValue: true, denominator: "all" },
        },
      ],
    },
  })

  assert.equal(form.questions.length, 3)

  const [q1, q2, q3] = form.questions
  assert.equal(q1.sectionId, "sec-1")
  assert.equal(q1.required, false)
  assert.deepEqual(q1.title, { en: "", ar: "" })
  assert.deepEqual(q1.help, { en: "", ar: "" })
  assert.deepEqual(q1.validation, {})
  assert.deepEqual(q1.config, defaultConfig("short_text"))
  assert.deepEqual(q1.conditions, [])
  assert.deepEqual(q1.scoring, {
    weight: 1,
    included: true,
    naAllowed: false,
    unknownAllowed: false,
    denominator: "answered",
  })

  assert.deepEqual(q2.scoring, {
    weight: 1,
    included: false,
    naAllowed: false,
    unknownAllowed: false,
    denominator: "answered",
  })

  assert.equal(q3.required, true)
  assert.deepEqual(q3.title, { en: "", ar: "" })
  assert.deepEqual(q3.help, { en: "", ar: "" })
  assert.deepEqual(q3.validation, {})
  assert.deepEqual(q3.config, defaultConfig("boolean"))
  assert.deepEqual(q3.conditions, [])
  assert.deepEqual(q3.scoring, {
    weight: 3,
    included: true,
    passValue: true,
    naAllowed: false,
    unknownAllowed: false,
    denominator: "all",
  })

  // Regression guard: reading scoring.included on every question must never throw
  assert.deepEqual(form.questions.map((q) => q.scoring.included), [true, false, true])
})

