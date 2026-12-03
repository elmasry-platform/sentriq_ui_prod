import test from "node:test"
import assert from "node:assert/strict"
import { readCheck, problemLine } from "./check-result.ts"

test("empty list is valid; a list with items is problems", () => {
  assert.equal(readCheck([]).kind, "valid")
  assert.equal(readCheck({ errors: [] }).kind, "valid")
  assert.equal(readCheck({ valid: true }).kind, "valid")
  const r = readCheck({ errors: [{ code: "form_validation_failed", questionId: "q1" }, "x"] })
  assert.equal(r.kind, "problems"); if (r.kind === "problems") assert.equal(r.problems.length, 2)
})
test("an unknown body is unclear, never valid", () => {
  for (const b of [undefined, null, {}, "ok", 5, { errors: "no" }, { valid: false }]) assert.equal(readCheck(b).kind, "unclear")
})
test("problem line: known code uses our text in both languages; unknown shows the server's own text, never hidden", () => {
  assert.ok(problemLine({ code: "form_validation_failed" }, "ar").length > 3)
  assert.equal(problemLine({ code: "weird_code", message: "Raw text" }, "en"), "Raw text")
  assert.equal(problemLine({ code: "weird_code" }, "ar"), "weird_code")
  assert.equal(problemLine({ code: "weird_code", where: "q1" }, "en"), "weird_code (q1)")
})
test("both Backend shapes: bare array (today) and { valid, errors } (next)", () => {
  assert.equal(readCheck({ valid: true, errors: [] }).kind, "valid")
  const e = readCheck({ valid: false, errors: [{ code: "no_answerable_question" }] })
  assert.equal(e.kind, "problems")
  if (e.kind === "problems") { assert.equal(problemLine(e.problems[0], "en"), "Add at least one question."); assert.ok(/[\u0600-\u06FF]/.test(problemLine(e.problems[0], "ar"))) }
  assert.equal(readCheck([{ code: "no_answerable_question" }]).kind, "problems")
  assert.equal(readCheck({ valid: false, errors: [] }).kind, "unclear")
  assert.equal(readCheck({ valid: true, errors: [{ code: "x" }] }).kind, "problems")
})
test("known codes read in Arabic, and the same problem reads in English when the language is switched back", () => {
  const p = { code: "form_validation_failed" }
  assert.match(problemLine(p, "ar"), /[\u0600-\u06FF]/)
  assert.equal(problemLine(p, "en"), "The form has errors. Fix the marked questions.")
  assert.match(problemLine({ code: "no_answerable_question" }, "ar"), /[\u0600-\u06FF]/)
  assert.match(problemLine({ code: "form_approve_not_permitted" }, "ar"), /[\u0600-\u06FF]/)
})
