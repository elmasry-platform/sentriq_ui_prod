import test from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import { asDateOnly, daysFromToday, isPastDue } from "./dates.ts"

const here = dirname(fileURLToPath(import.meta.url))

test("a due date equal to the company's today is never overdue", () => {
  assert.equal(isPastDue("2026-12-15", "2026-12-15", "open"), false)
  assert.equal(isPastDue("2026-12-15", "2026-12-15", "in_progress"), false)
  assert.equal(isPastDue("2026-12-15", "2026-12-15", "closure_requested"), false)
})

test("a due date earlier than the company's today is overdue, and a later one is not", () => {
  assert.equal(isPastDue("2026-12-14", "2026-12-15", "open"), true)
  assert.equal(isPastDue("2026-11-30", "2026-12-15", "in_progress"), true)
  assert.equal(isPastDue("2026-12-16", "2026-12-15", "open"), false)
})

test("a closed record is never overdue, whatever its date", () => {
  assert.equal(isPastDue("2026-01-01", "2026-12-15", "closed"), false)
})

test("with no company date there is no answer, so nothing is marked overdue", () => {
  // The device clock is not a substitute: no date means no highlight, not a guess.
  assert.equal(isPastDue("2026-01-01", null, "open"), false)
  assert.equal(isPastDue(null, "2026-12-15", "open"), false)
  assert.equal(isPastDue("not-a-date", "2026-12-15", "open"), false)
})

test("a timestamp is read as its date part, so a due date stays date-only", () => {
  assert.equal(asDateOnly("2026-12-15T23:30:00Z"), "2026-12-15")
  assert.equal(isPastDue("2026-12-15T23:30:00Z", "2026-12-15", "open"), false)
})

test("the answer does not change with the device timezone or clock", () => {
  // The same two dates under two extreme device timezones and a device clock a day off.
  // A pure string comparison cannot see any of them; a Date-based one would.
  const script = `
    import { isPastDue } from ${JSON.stringify(join(here, "dates.ts"))}
    const today = isPastDue("2026-12-15", "2026-12-15", "open")
    const past = isPastDue("2026-12-14", "2026-12-15", "open")
    process.stdout.write(JSON.stringify({ today, past }))
  `
  for (const env of [
    { TZ: "Pacific/Kiritimati" },
    { TZ: "Pacific/Midway" },
    { TZ: "UTC" },
    { TZ: "Africa/Cairo" },
  ]) {
    const run = spawnSync(process.execPath, ["--experimental-strip-types", "--input-type=module", "-e", script], {
      encoding: "utf8",
      env: { ...process.env, ...env },
    })
    assert.equal(run.status, 0, run.stderr)
    assert.deepEqual(JSON.parse(run.stdout), { today: false, past: true }, `device timezone ${env.TZ}`)
  }
})

test("day counts are whole days between date-only values", () => {
  assert.equal(daysFromToday("2026-12-15", "2026-12-15"), 0)
  assert.equal(daysFromToday("2026-12-15", "2026-12-18"), 3)
  assert.equal(daysFromToday("2026-12-15", "2026-12-12"), -3)
  assert.equal(daysFromToday(null, "2026-12-12"), null)
})
