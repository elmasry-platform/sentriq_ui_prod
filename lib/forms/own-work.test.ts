import test from "node:test"
import assert from "node:assert/strict"
import { isOwnWork, readCompare, readCompareDetail } from "./backend-forms.ts"

test("the sender or last editor is own work; others and unknown own id are not", () => {
  const row = { submittedBy: "u1", lastEditedBy: "u2" }
  assert.equal(isOwnWork(row, "u1"), true)
  assert.equal(isOwnWork(row, "u2"), true)
  assert.equal(isOwnWork(row, "u3"), false)
  assert.equal(isOwnWork(row, null), false)
  assert.equal(isOwnWork({ submittedBy: null, lastEditedBy: null }, "u1"), false)
})
test("compare detail reads strings and id-like objects, skips the rest, null when empty", () => {
  assert.deepEqual(readCompareDetail({ identical: false, added: ["q2", { questionId: "q3" }], removed: [{ id: "q1" }], changed: [{ key: "q4" }, 5] }), { added: ["q2", "q3"], removed: ["q1"], changed: ["q4"] })
  assert.equal(readCompareDetail({ identical: false }), null)
  assert.equal(readCompareDetail(null), null)
  assert.equal(readCompareDetail("x"), null)
})
test("real Backend compare body (TEST, 2 versions): added q2 is listed, nothing else", () => {
  const body = { added: ["q2"], changed: [], removed: [], identical: false, sections_changed: true, title_changed: false, from_version: 1, to_version: 2 }
  assert.deepEqual(readCompareDetail(body), { added: ["q2"], removed: [], changed: [] })
  assert.equal(readCompare(body), "different")
})
