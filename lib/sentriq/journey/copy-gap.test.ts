import test from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..")

test("docs/spec/COPY-GAP.md matches the screens: the English-only gap is counted, and cannot grow silently", () => {
  const run = spawnSync(process.execPath, [join(root, "scripts/copy-gap.mjs"), "--check"], { encoding: "utf8" })
  assert.equal(run.status, 0, run.stderr || run.stdout)
  assert.match(run.stdout, /English-only strings across/)
})
