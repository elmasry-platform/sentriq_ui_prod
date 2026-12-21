import test from "node:test"
import assert from "node:assert/strict"

import { isAmbiguous, isNotFound, refusalText } from "./error-text.ts"

const ARABIC = (en: string) => `ar:${en}`

function refusal(status: number, code: string, message: string, messageAr: string | null = null) {
  const error = new Error(message) as Error & { name: string; status: number; code: string; messageAr: string | null }
  error.name = "JourneyApiError"
  error.status = status
  error.code = code
  error.messageAr = messageAr
  return error
}

const NOT_FOUND = [
  refusal(404, "company_not_found", "No such company."),
  refusal(404, "entitlement_not_found", "That company has no such module."),
  refusal(404, "operator_not_found", "No operator uses that email."),
  refusal(404, "person_not_found", "No member of this company uses that email."),
]

const AMBIGUOUS = [
  refusal(409, "ambiguous_operator", "More than one operator uses that email. Address the operator by id."),
  refusal(409, "ambiguous_invitation", "That address has more than one invitation. Address the invitation by id."),
  refusal(409, "ambiguous_person", "More than one member matches that email. Address the member by id."),
  refusal(409, "ambiguous_entitlement", "More than one entitlement answers to that key. Address the entitlement by id."),
]

test("each of the four not-found answers keeps its own sentence", () => {
  const shown = new Set(NOT_FOUND.map((error) => refusalText("en", error, "The save failed.", ARABIC)))
  assert.equal(shown.size, 4)
  for (const error of NOT_FOUND) assert.ok(!shown.has("The save failed."))
})

test("each of the four ambiguous answers keeps its own sentence, and tells the operator to choose by id", () => {
  const shown = AMBIGUOUS.map((error) => refusalText("en", error, "The save failed.", ARABIC))
  assert.equal(new Set(shown).size, 4)
  for (const line of shown) assert.match(line, /by id/)
})

test("all eight refusals are distinct from each other", () => {
  const shown = [...NOT_FOUND, ...AMBIGUOUS].map((error) => refusalText("en", error, "The save failed.", ARABIC))
  assert.equal(new Set(shown).size, 8)
})

test("Arabic prefers the server's Arabic, and never renders blank when it is missing", () => {
  assert.equal(refusalText("ar", refusal(409, "ambiguous_person", "More than one member.", "أكثر من عضو."), "The save failed.", ARABIC), "أكثر من عضو.")
  assert.equal(refusalText("ar", refusal(404, "person_not_found", "No member."), "The save failed.", ARABIC), "No member.")
})

test("a code the screen has never seen still shows the server's sentence", () => {
  assert.equal(refusalText("en", refusal(409, "code_taken", "That tenant code is already in use."), "The save failed.", ARABIC), "That tenant code is already in use.")
})

test("a failure that never reached the server falls back to the screen's line, translated", () => {
  assert.equal(refusalText("en", new Error("offline"), "The save failed.", ARABIC), "The save failed.")
  assert.equal(refusalText("ar", new Error("offline"), "The save failed.", ARABIC), "ar:The save failed.")
  assert.equal(refusalText("en", null, "The save failed.", ARABIC), "The save failed.")
})

test("not-found and ambiguous are told apart by status and code prefix", () => {
  assert.ok(isNotFound(NOT_FOUND[0]))
  assert.ok(!isNotFound(AMBIGUOUS[0]))
  assert.ok(isAmbiguous(AMBIGUOUS[0]))
  assert.ok(!isAmbiguous(NOT_FOUND[0]))
  assert.ok(!isAmbiguous(refusal(409, "stale_revision", "Stale.")))
  assert.ok(!isAmbiguous(new Error("offline")))
})
