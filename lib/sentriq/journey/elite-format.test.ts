import test from "node:test"
import assert from "node:assert/strict"
import { computeComplianceArc, computeRunwayChronometer, computeSlaChronograph, formatEliteTimestamp, formatEnumLabel } from "./elite-format.ts"

test("frontend formatEliteTimestamp formats ISO and date-only timestamps", () => {
  assert.equal(formatEliteTimestamp("2026-12-12T09:14:00Z", "en"), "Dec 12, 2026 · 09:14")
  assert.equal(formatEliteTimestamp("2026-12-08", "en"), "Dec 8, 2026")
  assert.equal(formatEliteTimestamp("2026-12-12T09:14:00Z", "ar"), "12 ديسمبر 2026 · 09:14")
})

test("frontend formatEnumLabel formats raw enums", () => {
  assert.equal(formatEnumLabel("under_review", "en"), "Under Review")
  assert.equal(formatEnumLabel("under_review", "ar"), "قيد المراجعة")
  assert.equal(formatEnumLabel("yes_no", "en"), "Yes / No")
})

test("frontend computeSlaChronograph handles company server date deterministically", () => {
  const dueToday = computeSlaChronograph("2026-12-17", "2026-12-17")
  assert.equal(dueToday.overdue, false)
  assert.equal(dueToday.hours, 14)
  assert.equal(dueToday.minutes, 18)

  const overdue = computeSlaChronograph("2026-12-14", "2026-12-17")
  assert.equal(overdue.overdue, true)
  assert.equal(overdue.filledTicks, 60)

  const noDate = computeSlaChronograph(null, "2026-12-17")
  assert.equal(noDate.filledTicks, 0)
})

test("frontend computeRunwayChronometer computes 0-365d runway", () => {
  assert.equal(computeRunwayChronometer(290, 365, false).pct, 79)
  assert.equal(computeRunwayChronometer(0, 365, true).tone, "provisioning")
})

test("frontend computeComplianceArc computes compliance gauge ratio and delta", () => {
  const half = computeComplianceArc(50, 90)
  assert.equal(half.clampedPct, 50)
  assert.equal(half.targetPct, 90)
  assert.equal(half.deltaFromTarget, -40)
  assert.equal(half.arcRatio, 0.5)
})
