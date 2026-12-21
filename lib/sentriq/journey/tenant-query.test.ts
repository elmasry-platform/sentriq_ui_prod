import test from "node:test"
import assert from "node:assert/strict"

import { readsTenantFromQuery, tenantQuery } from "./tenant-query.ts"

const T = "c9c55555-2c22-437d-b285-718f02e16ead"

test("the four routes that read the tenant from the query are covered, list and detail", () => {
  for (const path of ["/v1/findings", "/v1/actions", "/v1/inspections", "/v1/forms"]) {
    assert.equal(readsTenantFromQuery(path), true, path)
    assert.equal(readsTenantFromQuery(`${path}/1c2d`), true, `${path}/id`)
    assert.equal(readsTenantFromQuery(`${path}/1c2d/transitions`), true, `${path}/id/action`)
  }
})

test("routes that read the header keep their query untouched", () => {
  for (const path of ["/v1/sites", "/v1/people", "/v1/org-units", "/v1/dashboard/company-home", "/v1/engagements", "/v1/reports/definitions"]) {
    assert.equal(readsTenantFromQuery(path), false, path)
    assert.deepEqual(tenantQuery(path, T, { limit: 25 }), { limit: 25 })
  }
})

test("a similar-looking route is not a prefix match", () => {
  assert.equal(readsTenantFromQuery("/v1/findings-summary"), false)
  assert.equal(readsTenantFromQuery("/v1/actionsx"), false)
})

test("the tenant is added next to the caller's own filters", () => {
  assert.deepEqual(tenantQuery("/v1/findings", T, { status: "open", limit: 25 }), { tenantId: T, status: "open", limit: 25 })
  assert.deepEqual(tenantQuery("/v1/actions", T, undefined), { tenantId: T })
})

test("a caller that sets tenantId itself wins, and no tenant means no parameter", () => {
  assert.deepEqual(tenantQuery("/v1/findings", T, { tenantId: "explicit" }), { tenantId: "explicit" })
  assert.deepEqual(tenantQuery("/v1/findings", null, { limit: 25 }), { limit: 25 })
  assert.deepEqual(tenantQuery("/v1/findings", undefined, undefined), undefined)
})
