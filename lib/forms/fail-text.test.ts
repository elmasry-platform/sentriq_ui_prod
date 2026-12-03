import test from "node:test"
import assert from "node:assert/strict"
import { failMessage } from "./fail-text.ts"
import { serverErrorText } from "../inspections/server-error-text.ts"

const f = (kind: "auth" | "offline" | "timeout" | "retry_later" | "rejected" | "server", status: number, code: string, extra = {}) => ({ ok: false as const, kind, status, code, retryAfterMs: 0, ...extra })
const cases = [
  ["504 database_timeout, outcome unknown", f("server", 504, "database_timeout", { outcomeUnknown: true })],
  ["403 forbidden code", f("rejected", 403, "form_not_permitted")],
  ["409 revision conflict", f("rejected", 409, "form_revision_conflict")],
  ["422 with details", f("rejected", 422, "form_validation_failed")],
] as const
for (const [name, r] of cases) {
  test(`failMessage is the same text the screen first shows, EN and AR: ${name}`, () => {
    for (const lang of ["en", "ar"] as const) {
      assert.equal(failMessage(r, lang), serverErrorText(r.code, lang))
      assert.ok(failMessage(r, lang).length > 0)
    }
    assert.notEqual(failMessage(r, "en"), failMessage(r, "ar"))
  })
}
test("401 uses the http_401 text", () => assert.equal(failMessage(f("auth", 401, "http_401"), "en"), serverErrorText("http_401", "en")))
