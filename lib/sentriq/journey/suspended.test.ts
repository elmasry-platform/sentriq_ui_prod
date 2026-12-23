import test from "node:test"
import assert from "node:assert/strict"

import {
  isCompanySuspended,
  isSuspendedRefusal,
  suspendedNoticeFor,
  suspendedWayOut,
  CLOSED_NOTICE,
  CLOSED_NOTICE_AR,
  SUSPENDED_NOTICE,
  SUSPENDED_NOTICE_AR,
} from "./suspended.ts"

test("a company is suspended only when the server says so: a missing or empty status is not a suspension", () => {
  assert.equal(isCompanySuspended({ status: "suspended" }), true)
  assert.equal(isCompanySuspended({ status: "closed" }), true)
  assert.equal(isCompanySuspended({ status: "active" }), false)
  assert.equal(isCompanySuspended({ status: null }), false)
  assert.equal(isCompanySuspended({}), false)
  assert.equal(isCompanySuspended(null), false)
  assert.equal(isCompanySuspended(undefined), false)
})

test("the notice follows the page language, and an active company gets none", () => {
  assert.deepEqual(suspendedNoticeFor({ status: "suspended" }, "en"), SUSPENDED_NOTICE)
  assert.deepEqual(suspendedNoticeFor({ status: "suspended" }, "ar"), SUSPENDED_NOTICE_AR)
  assert.equal(suspendedNoticeFor({ status: "active" }, "ar"), null)
  assert.equal(suspendedNoticeFor(null, "en"), null)
})

test("a closed company is not promised a re-enable: it gets its own sentence, in both languages", () => {
  assert.deepEqual(suspendedNoticeFor({ status: "closed" }, "en"), CLOSED_NOTICE)
  assert.deepEqual(suspendedNoticeFor({ status: "closed" }, "ar"), CLOSED_NOTICE_AR)
  assert.notDeepEqual(CLOSED_NOTICE, SUSPENDED_NOTICE)
  assert.notDeepEqual(CLOSED_NOTICE_AR, SUSPENDED_NOTICE_AR)
})

test("only the API's own refusal code counts as a suspension", () => {
  assert.equal(isSuspendedRefusal("company_suspended"), true)
  assert.equal(isSuspendedRefusal("capability_denied"), false)
  assert.equal(isSuspendedRefusal(""), false)
  assert.equal(isSuspendedRefusal(null), false)
  assert.equal(isSuspendedRefusal(undefined), false)
})

test("an operator is sent to the control plane and a member back to sign-in, in either language", () => {
  assert.deepEqual(suspendedWayOut({ platform: true }, "en"), { href: "/platform/overview", label: "Open Platform Workspace" })
  assert.deepEqual(suspendedWayOut({ platform: false }, "en"), { href: "/signin", label: "Back to sign in" })
  assert.deepEqual(suspendedWayOut(null, "en"), { href: "/signin", label: "Back to sign in" })
  assert.deepEqual(suspendedWayOut({ platform: true }, "ar"), { href: "/platform/overview", label: "فتح مساحة عمل المنصة" })
  assert.deepEqual(suspendedWayOut({ platform: false }, "ar"), { href: "/signin", label: "العودة إلى تسجيل الدخول" })
})
