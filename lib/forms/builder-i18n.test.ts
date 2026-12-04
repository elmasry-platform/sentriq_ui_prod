import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { BUILDER_AR, fieldsCount, questionsCountEn, sectionsCountEn, trBuilder } from "./builder-i18n.ts"
import { createQuestion, emptyForm, localizeAnswerError } from "./domain.ts"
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

test("localizeAnswerError localizes required, numeric, minLength, date, gps, multi_select, and repeat_group errors in EN and AR", () => {
  const qReq = createQuestion("short_text", "s1"); qReq.required = true
  assert.equal(localizeAnswerError(qReq, "", "en"), "This field is required.")
  assert.equal(localizeAnswerError(qReq, "", "ar"), "هذا الحقل مطلوب.")

  const qInt = createQuestion("integer", "s1")
  assert.equal(localizeAnswerError(qInt, 1.5, "en"), "Enter a whole number.")
  assert.equal(localizeAnswerError(qInt, 1.5, "ar"), "أدخل عددًا صحيحًا.")

  const qDec = createQuestion("decimal", "s1"); qDec.config.min = 0; qDec.config.max = 10; qDec.config.precision = 2
  assert.equal(localizeAnswerError(qDec, 15, "en"), "Enter a number within the configured bounds.")
  assert.equal(localizeAnswerError(qDec, 15, "ar"), "أدخل رقمًا ضمن الحدود المحددة.")
  assert.equal(localizeAnswerError(qDec, 1.234, "en"), "Number exceeds the configured decimal precision.")
  assert.equal(localizeAnswerError(qDec, 1.234, "ar"), "يتجاوز الرقم الدقة العشرية المحددة.")

  const qMin = createQuestion("short_text", "s1"); qMin.config.minLength = 5
  assert.equal(localizeAnswerError(qMin, "ab", "en"), "Minimum length is 5.")
  assert.equal(localizeAnswerError(qMin, "ab", "ar"), "الحد الأدنى للطول هو ٥.")

  const qDate = createQuestion("date", "s1"); qDate.config.minDate = "2026-01-01"; qDate.config.maxDate = "2026-12-31"
  assert.equal(localizeAnswerError(qDate, "2026-02-30", "en"), "Enter a valid date.")
  assert.equal(localizeAnswerError(qDate, "2026-02-30", "ar"), "أدخل تاريخًا صالحًا.")
  assert.equal(localizeAnswerError(qDate, "2025-12-31", "en"), "Date is outside the configured range.")
  assert.equal(localizeAnswerError(qDate, "2025-12-31", "ar"), "التاريخ خارج النطاق المحدد.")

  const qGps = createQuestion("gps", "s1")
  assert.equal(localizeAnswerError(qGps, "95,200", "en"), "Enter latitude (−90 to 90) and longitude (−180 to 180).")
  assert.equal(localizeAnswerError(qGps, "95,200", "ar"), "أدخل خط العرض (90− إلى 90) وخط الطول (180− إلى 180).")

  const qMulti = createQuestion("multi_select", "s1")
  assert.equal(localizeAnswerError(qMulti, "not-array", "en"), "Choose one or more valid options.")
  assert.equal(localizeAnswerError(qMulti, "not-array", "ar"), "اختر خيارًا صالحًا واحدًا أو أكثر.")
  assert.equal(localizeAnswerError(qMulti, ["bad-choice"], "en"), "Choose a valid option.")
  assert.equal(localizeAnswerError(qMulti, ["bad-choice"], "ar"), "اختر خيارًا صالحًا.")

  const qRep = createQuestion("repeat_group", "s1")
  qRep.config.minRows = 2
  qRep.config.maxRows = 3
  qRep.config.children = [{ id: "c1", type: "integer", label: { en: "Count", ar: "العدد" }, required: true, config: {} }]
  assert.equal(localizeAnswerError(qRep, "bad", "en"), "Enter repeating rows.")
  assert.equal(localizeAnswerError(qRep, "bad", "ar"), "أدخل صفوفًا متكررة.")
  assert.equal(localizeAnswerError(qRep, [{}], "en"), "Row count is outside the configured range.")
  assert.equal(localizeAnswerError(qRep, [{}], "ar"), "عدد الصفوف خارج النطاق المحدد.")
  qRep.config.minRows = 1
  assert.equal(localizeAnswerError(qRep, [{}], "en"), "Row 1: Count is required.")
  assert.equal(localizeAnswerError(qRep, [{}], "ar"), "الصف ١: العدد مطلوب.")
  assert.equal(localizeAnswerError(qRep, [{ c1: 1.5 }], "en"), "Row 1: enter a whole number for Count.")
  assert.equal(localizeAnswerError(qRep, [{ c1: 1.5 }], "ar"), "الصف ١: أدخل عددًا صحيحًا لحقل العدد.")
})

test("new builder toolbar, settings, and validation strings have Arabic translations", () => {
  const keys = [
    "Section settings",
    "Check form",
    "Move up",
    "Move down",
    "Not configured",
    "Move section up",
    "Move section down",
    "Remove rule",
    "Validation issues",
    "No validation issues found.",
    "Read-only",
  ]
  for (const key of keys) {
    assert.equal(trBuilder(false, key), key)
    const arText = trBuilder(true, key)
    assert.notEqual(arText, key, `${key} should translate in Arabic`)
    assert.match(arText, /[\u0600-\u06FF]/, `${key} translation should contain Arabic text`)
  }
})

