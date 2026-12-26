import test from "node:test"
import assert from "node:assert/strict"

import { CAPABILITY, allows, allowsForSite, can, canByName, siteInDelegation } from "./capabilities.ts"
import type { CapabilityEnvelope } from "./capabilities.ts"
import { actionLifecycleIndex, findingBucket, inspectionBucket, statusLabel } from "./status.ts"

const envelope: CapabilityEnvelope = {
  items: [
    { capabilityKey: "hse.reports.read", effective: "allowed", reasonKey: "explicit_allow" },
    {
      capabilityKey: "hse.actions.close",
      effective: "denied",
      reasonKey: "task_deny_overrides_broader_allow",
      explicitDenyReason: "Denied (Fail-Closed): task-level explicit deny",
      explicitDenyReasonAr: "مرفوض",
    },
  ],
  delegatedSiteIds: ["site-a"],
}

test("a capability the server granted is allowed", () => {
  assert.equal(allows(envelope, "hse.reports.read"), true)
})

test("a denied capability carries the server's reason", () => {
  const decision = can(envelope, "hse.actions.close")
  assert.equal(decision.allowed, false)
  assert.equal(decision.reasonKey, "task_deny_overrides_broader_allow")
  assert.match(decision.explicitDenyReason ?? "", /Fail-Closed/)
})

test("a capability the envelope does not mention is denied, not assumed", () => {
  assert.equal(allows(envelope, "hse.actions.verify"), false)
})

test("no envelope, no key, and an expired row all deny", () => {
  assert.equal(allows(null, "hse.reports.read"), false)
  assert.equal(allows(envelope, null), false)
  assert.equal(allows(envelope, ""), false)
  assert.equal(
    allows({ items: [{ capabilityKey: "hse.forms.publish", effective: "expired", reasonKey: "expired" }] }, "hse.forms.publish"),
    false,
  )
})

test("journey capabilities use the dotted keys the database published, never CONTRACT's flat names", () => {
  assert.equal(CAPABILITY.publishForms, "hse.forms.approve")
  assert.equal(CAPABILITY.startInspection, "hse.inspections.create")
  assert.equal(CAPABILITY.verifyCriticalClosure, "hse.actions.close_review.critical")
  assert.equal(CAPABILITY.exportReports, "hse.reports.read")
  for (const key of Object.values(CAPABILITY)) assert.ok(key && key.length > 0)
  // The flat CONTRACT spellings are not capabilities in this product.
  assert.equal(allows(envelope, "publish_forms"), false)
  assert.equal(allows(envelope, "manage_inspections"), false)
})

test("a journey capability the envelope has not granted still denies", () => {
  assert.equal(canByName(envelope, "publishForms").allowed, false)
  assert.equal(canByName(envelope, "startInspection").allowed, false)
})

test("delegation limits a site list only when the envelope carries one", () => {
  assert.equal(siteInDelegation(envelope, "site-a"), true)
  assert.equal(siteInDelegation(envelope, "site-b"), false)
  assert.equal(siteInDelegation({ items: [] }, "site-b"), true)
  assert.equal(siteInDelegation(envelope, null), false)
})

test("every stored status renders a label, current and legacy alike", () => {
  for (const status of [
    "open",
    "under_review",
    "closed",
    "action_created",
    "resolved",
    "queued",
    "in_progress",
    "completed",
    "draft",
    "submitted",
    "in_review",
    "returned",
    "approved",
    "closure_requested",
  ]) {
    const label = statusLabel(status)
    assert.ok(label, `no label for ${status}`)
    assert.ok(label.en.length > 0)
    assert.match(label.ar, /[\u0600-\u06FF]/, `no Arabic for ${status}`)
  }
})

test("an unknown status code has no label, so the screen shows the code instead of a guess", () => {
  assert.equal(statusLabel("something_new"), null)
  assert.equal(statusLabel(null), null)
})

test("legacy findings land in the right register tab", () => {
  assert.equal(findingBucket("open"), "open")
  assert.equal(findingBucket("action_created"), "open")
  assert.equal(findingBucket("under_review"), "under_review")
  assert.equal(findingBucket("closed"), "closed")
  assert.equal(findingBucket("resolved"), "closed")
})

test("legacy inspections land in the right register tab", () => {
  assert.equal(inspectionBucket("queued"), "queued")
  assert.equal(inspectionBucket("draft"), "queued")
  assert.equal(inspectionBucket("in_progress"), "in_progress")
  assert.equal(inspectionBucket("returned"), "in_progress")
  assert.equal(inspectionBucket("completed"), "completed")
  assert.equal(inspectionBucket("approved"), "completed")
})

test("the action lifecycle strip positions every stored status", () => {
  assert.equal(actionLifecycleIndex("open"), 0)
  assert.equal(actionLifecycleIndex("in_progress"), 1)
  assert.equal(actionLifecycleIndex("closure_requested"), 2)
  assert.equal(actionLifecycleIndex("closed"), 3)
  assert.equal(actionLifecycleIndex("resolved"), -1)
})

test("the People export key never opens an HSE report export", () => {
  const people: CapabilityEnvelope = { items: [{ capabilityKey: "export", effective: "allowed", reasonKey: "explicit_allow" }] }
  assert.equal(canByName(people, "exportReports").allowed, false)
  assert.equal(allowsForSite(people, CAPABILITY.exportReports, null), false)
})

test("a site-scoped report grant covers its own sites and no other", () => {
  const scoped: CapabilityEnvelope = {
    items: [{ capabilityKey: "hse.reports.read", effective: "allowed", reasonKey: "site_scoped_allow", scopeType: "site", scopeDetail: "site-a,site-c" }],
  }
  assert.equal(allowsForSite(scoped, CAPABILITY.exportReports, null), true)
  assert.equal(allowsForSite(scoped, CAPABILITY.exportReports, "site-a"), true)
  assert.equal(allowsForSite(scoped, CAPABILITY.exportReports, "site-b"), false)
})
