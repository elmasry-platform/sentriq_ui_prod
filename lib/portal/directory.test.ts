import test from "node:test"
import assert from "node:assert/strict"
import { memberLabel, memberNameMap, rosterRows, siteLabel, siteNameMap, siteOptions } from "./directory.ts"

test("site names come from the route, and an unknown id still renders as the id", () => {
  const names = siteNameMap([
    { id: "s1", name: "QA Site 2" },
    { id: "s2", name: "  مستودع الإسكندرية  " },
    { id: "s3", name: "   " },
  ])
  assert.equal(names.get("s1"), "QA Site 2")
  assert.equal(names.get("s2"), "مستودع الإسكندرية")
  assert.equal(names.has("s3"), false)
  assert.equal(siteLabel(names, "s1"), "QA Site 2")
  assert.equal(siteLabel(names, "s3"), "s3")
  assert.equal(siteLabel(names, "unknown"), "unknown")
  assert.equal(siteLabel(names, null), "—")
})

test("a failed or empty sites read degrades to the ids the caller already had", () => {
  for (const answer of [null, undefined, []]) {
    const names = siteNameMap(answer)
    assert.equal(names.size, 0)
    assert.equal(siteLabel(names, "2f42ca82-3c8d-45ac-8565-1eeb13e44ae3"), "2f42ca82-3c8d-45ac-8565-1eeb13e44ae3")
  }
})

test("picker options prefer named sites and fall back to the capability ids", () => {
  assert.deepEqual(siteOptions([{ id: "s1", name: "QA Site 2" }, { id: "s2", name: "" }], ["cap1"]), [
    { id: "s1", label: "QA Site 2" },
    { id: "s2", label: "s2" },
  ])
  assert.deepEqual(siteOptions([], ["cap1", "cap2"]), [
    { id: "cap1", label: "cap1" },
    { id: "cap2", label: "cap2" },
  ])
  assert.deepEqual(siteOptions(null, []), [])
})

test("member names resolve by membership id and by user id", () => {
  const names = memberNameMap([
    { id: "user-1", membershipId: "mem-1", displayName: "QA Super Three" },
    { id: "user-2", membershipId: "mem-2", displayName: null },
  ])
  assert.equal(memberLabel(names, "mem-1"), "QA Super Three")
  assert.equal(memberLabel(names, "user-1"), "QA Super Three")
  assert.equal(memberLabel(names, "mem-2"), "mem-2")
  assert.equal(memberLabel(names, ""), "—")
  assert.equal(memberLabel(memberNameMap(null), "mem-9"), "mem-9")
})

test("the roster keeps the caller, so a company with one member is not reported empty", () => {
  const solo = rosterRows([{ id: "u1", role: "company_superadmin" }], "u1")
  assert.equal(solo.length, 1)
  assert.equal(solo[0].isSelf, true)
  assert.equal(solo[0].role, "company_superadmin")
  const pair = rosterRows([{ id: "u1" }, { id: "u2" }], "u1")
  assert.deepEqual(pair.map((r) => r.isSelf), [true, false])
  assert.deepEqual(rosterRows([], "u1"), [])
  assert.deepEqual(rosterRows(null, "u1"), [])
})
