import test from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..")

test("every journey screen string has Arabic from an approved source", () => {
  const gap = readFileSync(join(root, "docs/spec/COPY-GAP.md"), "utf8")
  const count = /\*\*(\d+) distinct strings/.exec(gap)
  assert.ok(count, "COPY-GAP.md has no count line")
  assert.equal(count[1], "0", `still English-only: ${[...gap.matchAll(/^- (.+)$/gm)].map((m) => m[1]).join(" | ")}`)
})

test("docs/spec/COPY-GAP.md matches the screens: the English-only gap is counted, and cannot grow silently", () => {
  const run = spawnSync(process.execPath, [join(root, "scripts/copy-gap.mjs"), "--check"], { encoding: "utf8" })
  assert.equal(run.status, 0, run.stderr || run.stdout)
  assert.match(run.stdout, /English-only strings across/)
})
