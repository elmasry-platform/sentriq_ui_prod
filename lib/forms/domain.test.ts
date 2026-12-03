import test from "node:test"
import assert from "node:assert/strict"
import { answerableCount, canAddAnswerable, createQuestion, duplicateForm, emptyForm, validateAnswer, validateForm, validateQuestion, FIELD_TYPES, RUNNER_FIELD_TYPES } from "./domain.ts"

const add = (form: ReturnType<typeof emptyForm>, type: "short_text" | "instruction" | "repeat_group" = "short_text") => { const question = createQuestion(type, form.sections[0].id); if (type === "repeat_group") question.config.children = [{ id: "child_a", type: "integer", label: { en: "Child", ar: "فرعي" }, required: false, config: {} }]; form.questions.push(question); form.sections[0].questionIds.push(question.id); return question }
test("instruction is zero capacity; normal and repeat fields count once", () => { const form = emptyForm(); add(form); add(form, "instruction"); add(form, "repeat_group"); assert.equal(answerableCount(form), 2) })
test("capacity allows 150 and rejects the next answerable field", () => { const form = emptyForm(); for (let i = 0; i < 150; i++) add(form); assert.equal(answerableCount(form), 150); assert.equal(canAddAnswerable(form), false) })
test("duplication rejects forms beyond the answerable-question limit", () => {
  const form = emptyForm()
  for (let index = 0; index < 151; index++) add(form)
  assert.throws(() => duplicateForm(form), /cannot exceed 150/)
})
test("duplication remaps stable ids, creates draft, and excludes published snapshots", () => { const form = emptyForm(); const source = add(form); const target = add(form); target.conditions.push({ id: "r1", sourceQuestionId: source.id, operator: "equals", value: "yes", targetQuestionId: target.id, effect: "show" }); const copy = duplicateForm(form); assert.notEqual(copy.id, form.id); assert.notEqual(copy.questions[0].id, source.id); assert.equal(copy.questions[1].conditions[0].sourceQuestionId, copy.questions[0].id); assert.equal(copy.questions[1].conditions[0].targetQuestionId, copy.questions[1].id); assert.equal(copy.status, "Draft"); assert.equal(copy.publishedVersions.length, 0) })
test("integer accepts zero and rejects fractional values", () => { const question = createQuestion("integer", "s"); assert.equal(validateAnswer(question, 0), undefined); assert.equal(validateAnswer(question, 1.5), "Enter a whole number.") })
test("publish validation blocks empty form", () => { assert.ok(validateForm(emptyForm()).some((item) => item.message.includes("at least one"))) })
test("condition effects control visibility, required state, and evidence", async () => {
  const { getQuestionRuntimeStates } = await import("./domain.ts")
  const form = emptyForm()
  const source = add(form)
  const target = add(form)
  target.conditions = [
    { id: "show-rule", sourceQuestionId: source.id, operator: "equals", value: "yes", targetQuestionId: target.id, effect: "show" },
    { id: "required-rule", sourceQuestionId: source.id, operator: "equals", value: "yes", targetQuestionId: target.id, effect: "require" },
    { id: "evidence-rule", sourceQuestionId: source.id, operator: "equals", value: "yes", targetQuestionId: target.id, effect: "require_evidence" },
  ]
  assert.equal(getQuestionRuntimeStates(form, { [source.id]: "yes" })[target.id].visible, true)
  assert.equal(getQuestionRuntimeStates(form, { [source.id]: "yes" })[target.id].required, true)
  assert.equal(getQuestionRuntimeStates(form, { [source.id]: "yes" })[target.id].evidenceRequired, true)
  assert.equal(getQuestionRuntimeStates(form, { [source.id]: "no" })[target.id].visible, false)
})
test("multi-select answers validate arrays of stable choice ids", () => {
  const question = createQuestion("multi_select", "s")
  const firstChoice = question.config.choices![0]
  assert.equal(validateAnswer(question, [firstChoice.id]), undefined)
  assert.equal(validateAnswer(question, ["missing-choice"]), "Choose a valid option.")
})
test("form validation rejects inconsistent section membership and self conditions", () => {
  const form = emptyForm()
  const question = add(form)
  question.conditions.push({ id: "self", sourceQuestionId: question.id, operator: "equals", value: "x", targetQuestionId: question.id, effect: "hide" })
  assert.ok(validateForm(form).some((error) => error.message.includes("same question")))
  form.sections[0].questionIds = []
  assert.ok(validateForm(form).some((error) => error.message.includes("missing from its section")))
})
test("safe formula parser applies precedence, parentheses, and stable numeric references", async () => {
  const { evaluateFormula } = await import("./domain.ts")
  const question = createQuestion("integer", "s")
  assert.equal(evaluateFormula("({{" + question.id + "}} + 2) * 3", { [question.id]: 4 }, [question]), 18)
  assert.throws(() => evaluateFormula("1 / 0", {}, []), /zero/)
  assert.throws(() => evaluateFormula("1 + alert(1)", {}, []), /unsupported token/)
})
test("calculated values honor half-up, half-even, and truncate rounding", async () => {
  const { roundCalculated } = await import("./domain.ts")
  assert.equal(roundCalculated(1.235, 2, "half_up"), 1.24)
  assert.equal(roundCalculated(1.245, 2, "half_even"), 1.24)
  assert.equal(roundCalculated(1.249, 2, "truncate"), 1.24)
  assert.equal(roundCalculated(-1.235, 2, "half_up"), -1.24)
})

test("form validation detects calculated field dependency cycles", () => {
  const form = emptyForm()
  const first = add(form)
  const second = add(form)
  first.type = "calculated"
  first.config = { formula: `{{${second.id}}}`, dependencies: [second.id], precision: 2 }
  second.type = "calculated"
  second.config = { formula: `{{${first.id}}}`, dependencies: [first.id], precision: 2 }
  assert.ok(validateForm(form).some((error) => error.message.includes("circular dependencies")))
})
test("date and time conditions compare typed values chronologically", async () => {
  const { getQuestionRuntimeStates } = await import("./domain.ts")
  const form = emptyForm()
  const source = add(form)
  source.type = "time"
  const target = add(form)
  target.conditions = [{ id: "time-rule", sourceQuestionId: source.id, operator: "greater_than", value: "09:30", targetQuestionId: target.id, effect: "show" }]
  assert.equal(getQuestionRuntimeStates(form, { [source.id]: "10:15" })[target.id].visible, true)
  assert.equal(getQuestionRuntimeStates(form, { [source.id]: "09:00" })[target.id].visible, false)
  source.type = "date"
  target.conditions[0].value = "2026-04-01"
  assert.equal(getQuestionRuntimeStates(form, { [source.id]: "2026-04-02" })[target.id].visible, true)
})
test("boolean conditions preserve boolean values", async () => {
  const { getQuestionRuntimeStates } = await import("./domain.ts")
  const form = emptyForm()
  const source = add(form)
  source.type = "boolean"
  const target = add(form)
  target.conditions = [{ id: "boolean-rule", sourceQuestionId: source.id, operator: "equals", value: true, targetQuestionId: target.id, effect: "require" }]
  assert.equal(getQuestionRuntimeStates(form, { [source.id]: true })[target.id].required, true)
  assert.equal(getQuestionRuntimeStates(form, { [source.id]: false })[target.id].required, false)
})
test("local score derives from configured boolean pass values and weighted choices", async () => {
  const { calculateLocalScore } = await import("./domain.ts")
  const form = emptyForm()
  const boolean = add(form)
  boolean.type = "boolean"
  boolean.config = { passValue: true }
  boolean.scoring.weight = 2
  boolean.scoring.included = true
  const select = add(form, "short_text")
  select.type = "single_select"
  select.config = { choices: [{ id: "pass", label: { en: "Pass", ar: "ناجح" }, score: 10, finding: false }, { id: "fail", label: { en: "Fail", ar: "فشل" }, score: 0, finding: true }] }
  select.scoring.weight = 1
  assert.equal(calculateLocalScore(form, { [boolean.id]: true, [select.id]: "pass" }).score, 100)
  assert.equal(calculateLocalScore(form, { [boolean.id]: false, [select.id]: "fail" }).score, 0)
})

test("multi-select requires an array of unique configured choice IDs", () => {
  const question = createQuestion("multi_select", "s")
  assert.equal(validateAnswer(question, question.config.choices![0].id), "Choose one or more valid options.")
  assert.equal(validateAnswer(question, [question.config.choices![0].id, question.config.choices![0].id]), "Choose a valid option.")
})

test("date, time, and datetime answers validate valid formats and reject invalid values", () => {
  const date = createQuestion("date", "s")
  assert.equal(validateAnswer(date, "2026-11-19"), undefined)
  for (const value of ["2026-13-45", "19/11/2026", "2026-2-3"]) assert.equal(validateAnswer(date, value), "Enter a valid date.")

  const time = createQuestion("time", "s")
  assert.equal(validateAnswer(time, "14:30"), undefined)
  assert.equal(validateAnswer(time, "00:00"), undefined)
  for (const value of ["25:00", "2:30pm", "14:60"]) assert.equal(validateAnswer(time, value), "Enter a valid time in 24-hour format.")

  const datetime = createQuestion("datetime", "s")
  assert.equal(validateAnswer(datetime, "2026-11-19T14:30"), undefined)
  assert.equal(validateAnswer(datetime, "2026-11-19"), "Enter a valid date and time.")
})

test("date configuration validates ISO dates and enforces answer bounds", () => {
  const question = createQuestion("date", "s")
  question.config.minDate = "2026-01-01"
  question.config.maxDate = "2026-12-31"
  assert.deepEqual(validateQuestion(question), [])
  question.config.minDate = "not-a-date"
  assert.ok(validateQuestion(question).some((error) => error.includes("Minimum date must be a valid date.")))
  question.config.minDate = "2026-01-01"
  question.config.maxDate = "not-a-date"
  assert.ok(validateQuestion(question).some((error) => error.includes("Maximum date must be a valid date.")))
  question.config.maxDate = "2026-12-31"
  assert.equal(validateAnswer(question, "2025-12-31"), "Date is outside the configured range.")
  assert.equal(validateAnswer(question, "2027-01-01"), "Date is outside the configured range.")
})

test("field configuration validation catches invalid dates, choice scores and calculated precision", () => {
  const form = emptyForm()
  const date = add(form)
  date.type = "date"
  date.config = { minDate: "2026-02-30", maxDate: "2026-01-01" }
  const select = add(form)
  select.type = "single_select"
  select.config.choices = [{ id: "choice_a", label: { en: "A", ar: "أ" }, score: -1, finding: false }, { id: "choice_b", label: { en: "B", ar: "ب" }, score: null, finding: false }]
  const calculated = add(form)
  calculated.type = "calculated"
  calculated.config = { formula: "1 + 2", precision: 12, rounding: "unknown" }
  const errors = validateForm(form).map((error) => error.message)
  assert.ok(errors.some((message) => message.includes("valid date")))
  assert.ok(errors.some((message) => message.includes("Choice scores")))
  assert.ok(errors.some((message) => message.includes("precision")))
  assert.ok(errors.some((message) => message.includes("rounding")))
})

test("condition dependency cycles and invalid typed comparisons are rejected", () => {
  const form = emptyForm()
  const first = add(form)
  const second = add(form)
  first.conditions.push({ id: "rule-a", sourceQuestionId: second.id, operator: "equals", value: "x", targetQuestionId: first.id, effect: "show" })
  second.conditions.push({ id: "rule-b", sourceQuestionId: first.id, operator: "equals", value: "x", targetQuestionId: second.id, effect: "show" })
  const errors = validateForm(form)
  assert.ok(errors.some((error) => error.message.includes("cannot form a cycle")))
  const boolean = add(form)
  boolean.type = "boolean"
  boolean.conditions.push({ id: "bad-bool", sourceQuestionId: boolean.id, operator: "equals", value: "yes", targetQuestionId: first.id, effect: "hide" })
  boolean.conditions[0].sourceQuestionId = boolean.id
  boolean.conditions[0].targetQuestionId = boolean.id
  assert.ok(validateForm(form).some((error) => error.message.includes("same question")))
  boolean.conditions[0].targetQuestionId = first.id
  assert.ok(validateForm(form).some((error) => error.message.includes("true or false")))
})

test("capacity counts hidden answerable questions and excludes instructions and repeat children", () => {
  const form = emptyForm()
  const hidden = add(form)
  hidden.conditions.push({ id: "hide", sourceQuestionId: hidden.id, operator: "equals", value: "x", targetQuestionId: hidden.id, effect: "hide" })
  add(form, "instruction")
  const repeat = add(form, "repeat_group")
  repeat.config.children = [{ id: "a", type: "decimal", label: { en: "Amount", ar: "المبلغ" }, required: false, config: {} }]
  assert.equal(answerableCount(form), 2)
})

test("runner-supported types are real field types, and the unsupported ones stay out of the builder list", () => {
  for (const type of RUNNER_FIELD_TYPES) assert.ok((FIELD_TYPES as readonly string[]).includes(type))
  for (const type of ["barcode_qr", "repeat_group", "reference", "user", "site", "location"]) assert.ok(!RUNNER_FIELD_TYPES.includes(type as never))
})

import { localizeValidation, reviewStagesError } from "./lifecycle-messages.ts"
test("review stages: default 3, 0 to 3 accepted, 4 / -1 / 2.5 refused with review_stages_invalid (EN/AR)", () => {
  const form = emptyForm(); assert.equal(form.reviewStages, 3)
  const bad = (n: number) => { const f = emptyForm(); f.reviewStages = n; return validateForm(f).filter((e) => e.message.startsWith("review_stages_invalid")) }
  for (const n of [0, 1, 2, 3]) assert.equal(bad(n).length, 0, String(n))
  for (const n of [4, -1, 2.5, Number.NaN]) assert.equal(bad(n).length, 1, String(n))
  const old = emptyForm(); delete (old as { reviewStages?: number }).reviewStages; assert.equal(validateForm(old).filter((e) => e.message.startsWith("review_stages_invalid")).length, 0) // old saved forms
  assert.equal(localizeValidation(bad(4)[0].message, "en"), reviewStagesError("en")); assert.equal(localizeValidation(bad(4)[0].message, "ar"), reviewStagesError("ar"))
})

test("photo/file defaults: JPEG, PNG and PDF only (no webp, no heic, no heif); photo 10 MB, file 25 MB", async () => {
  const { defaultConfig } = await import("./domain.ts")
  const photo = defaultConfig("photo") as { mimeTypes: string[]; maxBytes: number }, file = defaultConfig("file") as { mimeTypes: string[]; maxBytes: number }
  assert.deepEqual(photo.mimeTypes, ["image/jpeg", "image/png"]); assert.equal(photo.maxBytes, 10 * 1024 * 1024)
  assert.deepEqual(file.mimeTypes, ["application/pdf"]); assert.equal(file.maxBytes, 25 * 1024 * 1024)
  const q = createQuestion("photo", "s1"); q.config = { ...photo, maxFiles: 5 }
  const f = (type: string) => [{ type, size: 100 } as File]
  assert.equal(validateAnswer(q, f("image/png")), undefined); assert.equal(validateAnswer(q, f("image/heic")), "A selected file has an unsupported type."); assert.equal(validateAnswer(q, f("image/heif")), "A selected file has an unsupported type.")
  assert.equal(validateAnswer(q, f("image/webp")), "A selected file has an unsupported type.")
})
