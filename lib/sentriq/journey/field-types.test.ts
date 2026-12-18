import test from "node:test"
import assert from "node:assert/strict"

import {
  canonicalFieldType,
  choicesFor,
  definitionFieldType,
  isChoiceType,
  isNumericFieldType,
  isOfferedFieldType,
  JOURNEY_FIELD_TYPES,
  optionsFromChoices,
} from "./field-types.ts"
import { definitionFromSections, type DefinitionQuestionInput } from "./form-definition.ts"

/** What private.form_runnable_types() accepts, as migration 202611250058 lists it. */
const DATABASE_RUNNABLE = [
  "short_text",
  "long_text",
  "integer",
  "decimal",
  "date",
  "time",
  "datetime",
  "boolean",
  "single_select",
  "multi_select",
  "photo",
  "file",
  "attestation",
  "signature",
  "instruction",
  "gps",
  "calculated",
]

function question(overrides: Partial<DefinitionQuestionInput> = {}): DefinitionQuestionInput {
  return {
    id: "q1",
    fieldType: "yes_no",
    promptEn: "Question",
    promptAr: "سؤال",
    required: true,
    autoFlagOnUnsafe: false,
    ...overrides,
  }
}

test("field types: every type the builder offers is one the database accepts", () => {
  for (const type of JOURNEY_FIELD_TYPES) {
    assert.ok(DATABASE_RUNNABLE.includes(definitionFieldType(type)), `${type} is not runnable in the database`)
  }
  // The two types the builder does not offer, and why: repeating_group has no such database type at
  // all (it is repeat_group, and not runnable), and calculated needs a formula the read route omits.
  assert.ok(!(JOURNEY_FIELD_TYPES as readonly string[]).includes("repeating_group"))
  assert.ok(!(JOURNEY_FIELD_TYPES as readonly string[]).includes("repeat_group"))
  assert.ok(!(JOURNEY_FIELD_TYPES as readonly string[]).includes("calculated"))
})

test("field types: the older names an existing draft may carry still open", () => {
  assert.equal(canonicalFieldType("text"), "short_text")
  assert.equal(canonicalFieldType("number"), "decimal")
  assert.equal(canonicalFieldType("single_choice"), "single_select")
  assert.equal(canonicalFieldType("multi_choice"), "multi_select")
  assert.equal(canonicalFieldType("boolean"), "yes_no")
  assert.equal(canonicalFieldType("yes_no"), "yes_no")
  assert.equal(canonicalFieldType("multi_select"), "multi_select")
  assert.equal(canonicalFieldType("repeat_group"), "repeat_group")
  assert.equal(isOfferedFieldType("multi_choice"), true)
  assert.equal(isOfferedFieldType("repeating_group"), false)
})

test("field types: yes_no is the only name that changes on the way to the definition", () => {
  assert.equal(definitionFieldType("yes_no"), "boolean")
  assert.equal(definitionFieldType("boolean"), "boolean")
  assert.equal(definitionFieldType("single_select"), "single_select")
  assert.equal(definitionFieldType("short_text"), "short_text")
})

test("field types: the choice and numeric families are the two the rules branch on", () => {
  assert.equal(isChoiceType("single_select"), true)
  assert.equal(isChoiceType("multi_choice"), true)
  assert.equal(isChoiceType("photo"), false)
  assert.equal(isNumericFieldType("integer"), true)
  assert.equal(isNumericFieldType("decimal"), true)
  assert.equal(isNumericFieldType("short_text"), false)
})

test("options: the two languages stay aligned by position", () => {
  assert.deepEqual(choicesFor(["Yes", "No"], ["نعم", "لا"]), [
    { en: "Yes", ar: "نعم" },
    { en: "No", ar: "لا" },
  ])
  // An Arabic label the author has not written yet falls back to the English one: the database
  // refuses a choice with an empty label in a declared language.
  assert.deepEqual(choicesFor(["Pass", "Fail"], ["", "رسوب"]), [
    { en: "Pass", ar: "Pass" },
    { en: "Fail", ar: "رسوب" },
  ])
  assert.deepEqual(choicesFor(null, null), [])
  assert.deepEqual(optionsFromChoices([{ label: { en: "A", ar: "أ" } }, { label: { en: "B", ar: null } }]), {
    options: ["A", "B"],
    optionsAr: ["أ", ""],
  })
})

test("definition: a multiple choice keeps both labels and the two choices the database requires", () => {
  const definition = definitionFromSections([
    {
      id: "s1",
      titleEn: "Section 1",
      titleAr: "القسم 1",
      questions: [question({ fieldType: "multi_select", options: ["1111", "5555"], optionsAr: ["ألف", "خمسة"] })],
    },
  ])
  const stored = (definition.questions as Array<Record<string, unknown>>)[0]
  assert.equal(stored.type, "multi_select")
  const config = stored.config as Record<string, unknown>
  const choices = config.choices as Array<{ id: string; label: { en: string; ar: string } }>
  assert.equal(choices.length, 2)
  assert.deepEqual(choices.map((choice) => choice.label), [
    { en: "1111", ar: "ألف" },
    { en: "5555", ar: "خمسة" },
  ])
  assert.equal(new Set(choices.map((choice) => choice.id)).size, choices.length)
  // Read back by the backend's journey mapper, which has always read config.options.
  assert.deepEqual(config.options, ["1111", "5555"])
  assert.deepEqual(config.optionsAr, ["ألف", "خمسة"])
})

test("definition: every offered type carries the config the database validates", () => {
  const sections = [
    {
      id: "s1",
      titleEn: "Section 1",
      titleAr: "القسم 1",
      questions: JOURNEY_FIELD_TYPES.map((type, index) => question({ id: `q${index}`, fieldType: type })),
    },
  ]
  const definition = definitionFromSections(sections)
  const stored = definition.questions as Array<Record<string, unknown>>
  assert.equal(stored.length, JOURNEY_FIELD_TYPES.length)
  for (const entry of stored) {
    const type = String(entry.type)
    const config = entry.config as Record<string, unknown>
    assert.ok(DATABASE_RUNNABLE.includes(type), `${type} is not runnable`)
    if (type === "single_select" || type === "multi_select") {
      const choices = config.choices as Array<{ id: string; label: { en: string; ar: string } }>
      assert.ok(choices.length >= 2, `${type} needs two choices`)
      for (const choice of choices) {
        assert.ok(choice.id, "every choice has an id")
        assert.ok(choice.label.en.trim(), "every choice has an English label")
        assert.ok(choice.label.ar.trim(), "every choice has an Arabic label")
      }
    }
    if (type === "short_text" || type === "long_text") {
      assert.ok(Number(config.maxLength) >= 1, `${type} needs a maxLength`)
    }
    if (type === "decimal") assert.ok(Number.isInteger(config.precision))
    if (type === "photo") {
      assert.ok(Number(config.maxFiles) >= 1)
      assert.ok(Number(config.maxBytes) <= 10485760)
    }
    if (type === "file") {
      assert.ok(Number(config.maxFiles) >= 1)
      assert.ok(Number(config.maxBytes) <= 26214400)
    }
  }
  // A select built from nothing still gets its two labelled choices, never a definition the database refuses.
  const empty = definitionFromSections([
    { id: "s2", titleEn: "S", titleAr: "س", questions: [question({ fieldType: "single_select", options: null })] },
  ])
  const emptyChoices = ((empty.questions as Array<Record<string, unknown>>)[0].config as Record<string, unknown>).choices as unknown[]
  assert.equal(emptyChoices.length, 2)
})

test("definition: the builder's names are stored as the database's, and the Arabic title is never dropped", () => {
  const definition = definitionFromSections([
    {
      id: "s1",
      titleEn: "Section",
      titleAr: "قسم",
      questions: [question({ fieldType: "yes_no", promptAr: "" })],
    },
  ])
  const stored = (definition.questions as Array<Record<string, unknown>>)[0]
  assert.equal(stored.type, "boolean")
  // The validator requires a title in every declared language; an empty Arabic prompt falls back to English.
  assert.deepEqual(stored.title, { en: "Question", ar: "Question" })
})

test("choices: the stored definition is read first, in both languages", async () => {
  const { questionChoices, choicesFromDefinition } = await import("./field-types.ts")
  const definition = {
    questions: [
      {
        id: "q1",
        config: { choices: [{ label: { en: "1111", ar: "ألف" } }, { label: { en: "5555", ar: "خمسة" } }] },
      },
    ],
  }
  // The mapped options alone lose the Arabic label; the definition carries both.
  assert.deepEqual(questionChoices({ id: "q1", options: ["1111", "5555"], optionsAr: null }, definition), {
    options: ["1111", "5555"],
    optionsAr: ["ألف", "خمسة"],
  })
  // A copy of a library template keeps its questions inside the section, not in a flat list.
  const inline = { sections: [{ questions: [{ id: "q9", config: { choices: [{ label: { en: "A", ar: "أ" } }] } }] }] }
  assert.deepEqual(choicesFromDefinition(inline, "q9"), { options: ["A"], optionsAr: ["أ"] })
  // No definition at all: fall back to what the route mapped.
  assert.deepEqual(questionChoices({ id: "q2", options: ["X"], optionsAr: ["س"] }, null), { options: ["X"], optionsAr: ["س"] })
  assert.deepEqual(questionChoices({ id: "q3", options: null, optionsAr: null }, { questions: [] }), { options: [], optionsAr: [] })
})
