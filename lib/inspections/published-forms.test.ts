import assert from "node:assert/strict"
import test from "node:test"

import { PUBLISHED_FORMS_LIMIT, publishedFormsOnly, publishedFormsQuery } from "./published-forms.ts"

test("the forms query carries only what GET /v1/forms accepts", () => {
  const q = publishedFormsQuery("8be466fa-897f-4c3a-a77b-b312926d5b8b")
  assert.deepEqual(Object.keys(q).sort(), ["limit", "tenantId"])
  assert.equal(q.tenantId, "8be466fa-897f-4c3a-a77b-b312926d5b8b")
  assert.equal(q.limit, PUBLISHED_FORMS_LIMIT)
  // A status filter is what broke the New inspection panel: the backend answers 400 for it.
  assert.equal("status" in q, false)
  assert.ok(Number(PUBLISHED_FORMS_LIMIT) <= 200, "limit must stay inside the API maximum")
})

test("only published templates are offered for a new inspection", () => {
  const rows = [
    { id: "a", status: "published" },
    { id: "b", status: "draft" },
    { id: "c", status: "in_approval" },
    { id: "d", status: "retired" },
    { id: "e" },
  ]
  assert.deepEqual(publishedFormsOnly(rows).map((r) => r.id), ["a"])
})

test("an empty or all-draft list leaves nothing to start from", () => {
  assert.deepEqual(publishedFormsOnly([]), [])
  assert.deepEqual(publishedFormsOnly([{ id: "x", status: "draft" }]), [])
})
