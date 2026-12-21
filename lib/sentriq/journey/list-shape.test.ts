import test from "node:test"
import assert from "node:assert/strict"

import { asPage } from "./list-shape.ts"

test("a bare array from the portal-era registers becomes a page", () => {
  assert.deepEqual(asPage([{ id: "a" }, { id: "b" }]), { items: [{ id: "a" }, { id: "b" }], nextCursor: null })
})

test("a contract page passes through with its cursor", () => {
  assert.deepEqual(asPage({ items: [{ id: "a" }], nextCursor: "c1" }), { items: [{ id: "a" }], nextCursor: "c1" })
})

test("an empty array and a missing body are both an empty page, never undefined items", () => {
  assert.deepEqual(asPage([]), { items: [], nextCursor: null })
  assert.deepEqual(asPage(null), { items: [], nextCursor: null })
  assert.deepEqual(asPage(undefined), { items: [], nextCursor: null })
  assert.deepEqual(asPage({ items: null } as unknown as { items: string[]; nextCursor: null }), { items: [], nextCursor: null })
})
