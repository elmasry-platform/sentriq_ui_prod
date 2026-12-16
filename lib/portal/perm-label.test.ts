import assert from "node:assert/strict"
import test from "node:test"
import { COPY } from "./copy.ts"
import { permissionLabel } from "./perm-label.ts"

const look = (lang: "en" | "ar") => (k: string) => (COPY[lang] as Record<string, string>)[k] ?? null

test("a phrase is composed from the generic words, in the reader's language", () => {
  assert.equal(permissionLabel("operations.contractors.create_edit", look("en")), "Create and edit contractors")
  assert.equal(permissionLabel("operations.engagements.export", look("ar")), "تصدير التعاقدات")
})

test("an unknown action word is the key, never a capitalised key", () => {
  // The catalogue owns capability names; this fallback must not invent one.
  assert.equal(permissionLabel("hse.contractors", look("en")), "hse.contractors")
  assert.equal(permissionLabel("x.some_thing.do_it", look("en")), "x.some_thing.do_it")
})

test("an Arabic screen never falls back to English words", () => {
  assert.equal(permissionLabel("hse.actions.close_review.critical", look("ar")), "hse.actions.close_review.critical")
})
