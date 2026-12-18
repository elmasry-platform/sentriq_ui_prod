import test from "node:test"
import assert from "node:assert/strict"

import { RETRY_DELAY_MS, shouldRetry } from "./retry.ts"

test("a GET is retried once on the transient statuses the API uses when it gives up", () => {
  for (const status of [502, 503, 504]) assert.equal(shouldRetry("GET", status, 0), true, `status ${status}`)
})

test("a write is never retried, whatever the status: it may already have been applied", () => {
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    for (const status of [502, 503, 504]) assert.equal(shouldRetry(method, status, 0), false, `${method} ${status}`)
  }
})

test("only one retry, and only for a transient status", () => {
  assert.equal(shouldRetry("GET", 504, 1), false)
  for (const status of [200, 400, 401, 403, 404, 409, 429]) assert.equal(shouldRetry("GET", status, 0), false, `status ${status}`)
})

test("the pause is short enough to sit inside a page load", () => {
  assert.ok(RETRY_DELAY_MS > 0 && RETRY_DELAY_MS <= 1000)
})
