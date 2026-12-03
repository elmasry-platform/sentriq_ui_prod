import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { BUILDER_AR, fieldsCount, questionsCountEn, sectionsCountEn, trBuilder } from "./builder-i18n.ts"
import { emptyForm } from "./domain.ts"
import { lifecycleFromForm, recordEdit } from "./lifecycle.ts"

const src = readFileSync(new URL("../../components/sentriq/inspection-builder.tsx", import.meta.url), "utf8")
test("every string the builder translates has Arabic, and no plain English text node is left", () => {
  const used = new Set([...src.matchAll(/\bT\("((?:[^"\\]|\\.)+)"\)/g)].map((m) => m[1]))
  assert.ok(used.size > 90, `only ${used.size} strings found`)
  for (const k of used) assert.ok(BUILDER_AR[k] && /[\u0600-\u06FF]|English|MIME|QR|\{\{/.test(BUILDER_AR[k]), `no Arabic for: ${k}`)
  const left = [...src.matchAll(/>([^<>{}=;()]*[A-Za-z]{3,}[^<>{}=;()]*)</g)].map((m) => m[1].trim()).filter((x) => x && !/^[:?\s]/.test(x) && !/[\u0600-\u06FF]/.test(x))
  assert.deepEqual(left, [], "English text nodes not wrapped in T()")
})
test("unknown strings stay as they are; English keeps its text", () => { assert.equal(trBuilder(true, "zzz"), "zzz"); assert.equal(trBuilder(false, "Publish"), "Publish"); assert.equal(trBuilder(true, "Publish"), "انشر") })
test("counts: English singular and plural, Arabic singular, dual, plural", () => {
  assert.deepEqual([1, 2, 5].map(sectionsCountEn), ["1 section", "2 sections", "5 sections"]); assert.deepEqual([1, 2].map(questionsCountEn), ["1 question", "2 questions"])
  assert.deepEqual([0, 1, 2, 3, 10, 11, 100].map((n) => fieldsCount(true, n)), ["0 حقلًا", "حقل واحد", "حقلان", "3 حقول", "10 حقول", "11 حقلًا", "100 حقلًا"]); assert.deepEqual([1, 6].map((n) => fieldsCount(false, n)), ["1 field", "6 fields"])
})
test("lifecycle starts from the saved template: Published is locked and an edit opens the next version; a revision draft is not a new form", () => {
  const pub = lifecycleFromForm({ id: "f", status: "Published", publishedVersions: [{ version: 1 }] }, "u")
  assert.equal(pub.state, "published"); assert.equal(pub.version, 1); assert.equal(pub.hasPublished, true)
  const edited = recordEdit(pub, { id: "u" }); assert.equal(edited.state, "draft"); assert.equal(edited.version, 2)
  const rev = lifecycleFromForm({ id: "f", status: "Draft", publishedVersions: [{ version: 1 }, { version: 2 }] }, "u"); assert.equal(rev.state, "draft"); assert.equal(rev.version, 3); assert.equal(rev.hasPublished, true)
  const fresh = lifecycleFromForm({ id: "f", status: "Draft", publishedVersions: [] }, "u"); assert.equal(fresh.hasPublished, false); assert.equal(fresh.version, 1)
  assert.equal(lifecycleFromForm({ id: "f", status: "Archived", publishedVersions: [{ version: 1 }] }, "u").state, "retired")
})
test("a new form without a title falls back to Untitled", () => { const e = emptyForm(); assert.equal(e.title.en, "Untitled form"); assert.equal(e.title.ar, "نموذج بدون عنوان") })
