import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { SERVER_ERROR_TEXT, serverErrorText } from "./server-error-text.ts"
import { normalizeServerCode } from "./server-contract.ts"

const AR = /[\u0600-\u06FF]/
test("every code has non-empty EN and Arabic text; AR does not use the banned word", () => {
  for (const [code, t] of Object.entries(SERVER_ERROR_TEXT)) {
    assert.ok(t.en.trim().length > 3, code)
    assert.match(t.ar, AR, code)
    assert.ok(!t.ar.includes("علامة"), code)
  }
})
test("no text promises a 100 MB figure (scope not decided)", () => {
  for (const [code, t] of Object.entries(SERVER_ERROR_TEXT)) { assert.ok(!/100\s*MB/i.test(t.en), code); assert.ok(!/100 ميغا/.test(t.ar), code) }
})
test("the three too-large codes show one text", () => {
  const a = SERVER_ERROR_TEXT.file_too_large, b = SERVER_ERROR_TEXT.evidence_photo_too_large, c = SERVER_ERROR_TEXT.evidence_file_too_large
  assert.deepEqual(a, b); assert.deepEqual(b, c)
})
test("the 21st-file code, type and content codes have text", () => {
  for (const code of ["evidence_inspection_full", "evidence_type_not_allowed", "evidence_type_blocked", "evidence_content_mismatch", "evidence_mime_mismatch", "evidence_infected", "http_401", "busy_retry", "rate_limited"]) assert.ok(SERVER_ERROR_TEXT[code], code)
})
test("unknown or missing code falls back to the generic server-problem text", () => {
  assert.equal(serverErrorText("nope", "en"), SERVER_ERROR_TEXT.database_error.en)
  assert.equal(serverErrorText(undefined, "ar"), SERVER_ERROR_TEXT.database_error.ar)
  assert.equal(serverErrorText("evidence_infected", "en"), SERVER_ERROR_TEXT.evidence_infected.en)
})
test("every lowercase code the UI normalizer maps is covered or intentionally local", () => {
  const local = new Set(["stale_revision", "not_editable", "not_found", "reply_required", "client_id_payload_mismatch", "access_revoked", "template_retired", "P0409", "55P03"])
  for (const k of ["forbidden", "inspection_revision_conflict", "busy_retry"]) assert.ok(SERVER_ERROR_TEXT[normalizeServerCode(k) === k ? k : k.toLowerCase()] || local.has(k), k)
})
test("module has no network or storage calls", () => { assert.ok(!/fetch\(|localStorage/.test(readFileSync("lib/inspections/server-error-text.ts", "utf8"))) })

test("F99.41: database_timeout says the change may be saved and to reload; invalid_tenant_id has text", () => {
  for (const code of ["database_timeout", "invalid_tenant_id"]) { const t = SERVER_ERROR_TEXT[code]; assert.ok(t.en.length > 10, code); assert.match(t.ar, AR, code) }
  assert.match(SERVER_ERROR_TEXT.database_timeout.en, /may or may not have been saved/); assert.match(SERVER_ERROR_TEXT.database_timeout.en, /Reload/)
  assert.notEqual(SERVER_ERROR_TEXT.database_timeout.en, SERVER_ERROR_TEXT.database_error.en)
})
test("server evidence 422 codes all have EN and AR text (no fallback to the generic database text)", () => {
  for (const code of ["unsupported_type", "evidence_type_not_allowed", "video_not_allowed", "file_too_large", "evidence_mime_mismatch", "submission_too_large", "evidence_inspection_full", "evidence_inspection_bytes_exceeded"]) {
    assert.ok(SERVER_ERROR_TEXT[code], code)
    assert.notEqual(serverErrorText(code, "en"), SERVER_ERROR_TEXT.database_error.en, code)
    assert.match(serverErrorText(code, "ar"), /[\u0600-\u06FF]/, code)
  }
  for (const t of Object.values(SERVER_ERROR_TEXT)) assert.doesNotMatch(t.en + t.ar, /heic|heif/i)
})

test("serverErrorText resolves FORBIDDEN, NOT_FOUND, and validation_failed case-insensitively in EN and AR", () => {
  const cases = [
    ["FORBIDDEN", "forbidden"],
    ["NOT_FOUND", "not_found"],
    ["validation_failed", "validation_failed"],
    ["VALIDATION_FAILED", "validation_failed"],
  ] as const
  for (const [input, key] of cases) {
    for (const lang of ["en", "ar"] as const) {
      assert.equal(serverErrorText(input, lang), SERVER_ERROR_TEXT[key][lang], `${input}:${lang}`)
      assert.notEqual(serverErrorText(input, lang), SERVER_ERROR_TEXT.database_error[lang], `${input}:${lang}`)
    }
  }
})

test("SERVER_ERROR_TEXT contains no internal draft or developer notes", () => {
  const forbiddenNote = /machine draft|DB 07\d|Client rule|needs native|اعرض رسالة الخادم/i
  for (const [code, entry] of Object.entries(SERVER_ERROR_TEXT)) {
    assert.doesNotMatch(entry.en, forbiddenNote, `${code}.en`)
    assert.doesNotMatch(entry.ar, forbiddenNote, `${code}.ar`)
  }
})

test("DB 084/090 evidence_object_changed and DB 088 schedule date limits have their own text", () => {
  const changed = SERVER_ERROR_TEXT.evidence_object_changed
  assert.match(changed.en, /changed after you uploaded/i)
  assert.match(changed.ar, AR)
  assert.notEqual(changed.en, SERVER_ERROR_TEXT.evidence_object_mismatch.en, "a changed object is its own state, not a generic mismatch")
  const start = SERVER_ERROR_TEXT.schedule_start_too_far
  assert.match(start.en, /two years/i)
  assert.match(start.ar, AR)
  const end = SERVER_ERROR_TEXT.schedule_end_too_far
  assert.match(end.en, /20 years/i)
  assert.match(end.ar, AR)
  assert.notEqual(start.en, end.en)
  // They must not fall back to the generic server-problem text.
  assert.equal(serverErrorText("evidence_object_changed", "en"), changed.en)
  assert.equal(serverErrorText("schedule_start_too_far", "ar"), start.ar)
})
