import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import { COPY_AR, COPY_AR_VARIANTS, COPY_SOURCE_ROWS } from "./copy-ar.ts"

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..")
const copyMd = readFileSync(join(root, "docs/spec/COPY.md"), "utf8")

/** Same row grammar as scripts/gen-copy.mjs. */
const ROW = /^\| (\S+\.tsx#\d+) \| (.*) \| (.*) \|$/

function rows() {
  return copyMd
    .split("\n")
    .map((line) => ROW.exec(line.trimEnd()))
    .filter((m): m is RegExpExecArray => m !== null)
    .map((m) => ({ key: m[1], en: m[2], ar: m[3] }))
}

test("the string table carries all 792 prototype strings", () => {
  assert.equal(rows().length, 792)
  assert.equal(COPY_SOURCE_ROWS, 792)
})

test("every catalogue entry has Arabic and English text", () => {
  for (const [en, ar] of Object.entries(COPY_AR)) {
    assert.ok(en.trim().length > 0, "empty English key")
    assert.ok(ar.trim().length > 0, `empty Arabic for "${en}"`)
    // Arabic must actually be Arabic: at least one letter in the Arabic block.
    assert.match(ar, /[\u0600-\u06FF]/, `"${en}" has no Arabic letters`)
  }
})

test("the catalogue is generated from COPY.md, not hand written", () => {
  // Every distinct English string in COPY.md resolves to the first Arabic the
  // prototype renders for it; no key is missing and no key is invented.
  const seen = new Map<string, string>()
  for (const row of rows()) if (!seen.has(row.en)) seen.set(row.en, row.ar)
  assert.deepEqual(
    Object.keys(COPY_AR).sort(),
    [...seen.keys()].sort(),
    "COPY_AR keys drifted from docs/spec/COPY.md",
  )
  for (const [en, ar] of seen) assert.equal(COPY_AR[en], ar, `wrong Arabic for "${en}"`)
})

test("strings the prototype words two ways keep both Arabic variants", () => {
  // "Site" is the header label (موقع) in one screen and the register column
  // (الموقع) in another; the first is the default and both must survive.
  assert.equal(COPY_AR["Site"], "موقع")
  assert.deepEqual([...(COPY_AR_VARIANTS["Site"] ?? [])], ["موقع", "الموقع"])
})
