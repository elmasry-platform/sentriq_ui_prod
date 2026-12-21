/**
 * The journey's field-type vocabulary, in one place.
 *
 * The database is the authority on which types a form may carry: private.form_runnable_types()
 * (migration 202611250058) lists seventeen, and the publish/save validator refuses anything else
 * with question_type_not_supported. Sixteen are offered here. `calculated` is left out on purpose:
 * the validator requires a formula that references numeric question ids, the read route does not
 * return it, and a type whose one required setting cannot be entered or reloaded is a broken form
 * waiting to happen. It comes back with the formula editor, not before. The builder used to keep its own shorter list
 * with its own names (text, number, single_choice, multi_choice), which meant a saved question came
 * back as short_text or multi_select and the type select then showed a value it did not offer, and
 * "repeating_group" was offered but the database has no such type at all.
 *
 * So the builder now speaks the database's names, with one deliberate exception: `boolean` travels
 * out of the backend as `yes_no` (forms.service.ts FIELD_TYPE), so yes_no is this side's name for it.
 */

/** Exactly private.form_runnable_types(), plus yes_no as the journey name of boolean. */
export const JOURNEY_FIELD_TYPES = [
  "yes_no",
  "short_text",
  "long_text",
  "integer",
  "decimal",
  "date",
  "time",
  "datetime",
  "single_select",
  "multi_select",
  "photo",
  "file",
  "attestation",
  "signature",
  "instruction",
  "gps",
] as const

export type JourneyFieldType = (typeof JOURNEY_FIELD_TYPES)[number]

/**
 * Names an older draft may still carry. `boolean` comes back as yes_no from the backend, but a
 * definition written before the mapping existed can hold the other four; canonicalising on read
 * keeps those drafts openable instead of showing an empty type select.
 */
const LEGACY_FIELD_TYPE: Record<string, string> = {
  boolean: "yes_no",
  text: "short_text",
  number: "decimal",
  single_choice: "single_select",
  multi_choice: "multi_select",
}

/** The builder's name for a type the definition stores, whatever the definition calls it. */
export function canonicalFieldType(raw: string | null | undefined): string {
  const value = (raw ?? "").trim()
  return LEGACY_FIELD_TYPE[value] ?? value
}

/** The name the definition stores. Only boolean differs; everything else is stored as named. */
export function definitionFieldType(journeyType: string): string {
  const canonical = canonicalFieldType(journeyType)
  return canonical === "yes_no" ? "boolean" : canonical
}

/** A type the builder offers. An unknown legacy value is kept visible but is not offered. */
export function isOfferedFieldType(raw: string | null | undefined): boolean {
  return (JOURNEY_FIELD_TYPES as readonly string[]).includes(canonicalFieldType(raw))
}

export const CHOICE_FIELD_TYPES = ["single_select", "multi_select"] as const

/** True for the two types whose answers are a list of labelled choices. */
export function isChoiceType(raw: string | null | undefined): boolean {
  return (CHOICE_FIELD_TYPES as readonly string[]).includes(canonicalFieldType(raw))
}

/** True for the two types whose answer is a number a formula may reference. */
export function isNumericFieldType(raw: string | null | undefined): boolean {
  const type = canonicalFieldType(raw)
  return type === "integer" || type === "decimal"
}

export interface ChoiceText {
  en: string
  ar: string
}

/**
 * The choices a select carries, aligned by position across the two languages.
 *
 * The database refuses a choice whose label is missing in either language the form declares
 * (choice_label_missing_language), and the journey always declares en and ar. So an Arabic label
 * the user has not written yet falls back to the English one rather than making the form unsaveable;
 * the editor still shows the empty Arabic field, so nothing is hidden from the author.
 */
export function choicesFor(options: string[] | null | undefined, optionsAr: string[] | null | undefined): ChoiceText[] {
  const en = (options ?? []).map((value) => (value ?? "").trim())
  const ar = (optionsAr ?? []).map((value) => (value ?? "").trim())
  return en.map((label, index) => ({ en: label, ar: ar[index] || label }))
}

/** The two aligned option arrays the builder edits, rebuilt from stored choices. */
export function optionsFromChoices(choices: ReadonlyArray<{ label?: { en?: string | null; ar?: string | null } | null }> | null | undefined): {
  options: string[]
  optionsAr: string[]
} {
  const rows = (choices ?? []).map((choice) => ({
    en: (choice?.label?.en ?? "").trim(),
    ar: (choice?.label?.ar ?? "").trim(),
  }))
  return { options: rows.map((row) => row.en), optionsAr: rows.map((row) => row.ar) }
}

/** A select needs two labelled choices or the definition is refused; a fresh one starts with two. */
export const MIN_CHOICES = 2

/** The default two choices a new select question starts with. */
export function defaultChoices(): ChoiceText[] {
  return [
    { en: "Option 1", ar: "الخيار 1" },
    { en: "Option 2", ar: "الخيار 2" },
  ]
}

/** The part of a stored form definition that carries a select question's choices. */
export interface DefinitionChoiceQuestion {
  id?: string | null
  config?: { choices?: Array<{ label?: { en?: string | null; ar?: string | null } | null }> | null } | null
}

export interface DefinitionChoices {
  questions?: DefinitionChoiceQuestion[] | null
  sections?: Array<{ questions?: DefinitionChoiceQuestion[] | null } | null> | null
}

/** The stored choices for one question, from the flat list or from a section's inline questions. */
export function choicesFromDefinition(definition: DefinitionChoices | null | undefined, questionId: string): { options: string[]; optionsAr: string[] } {
  const flat = definition?.questions?.find((entry) => entry?.id === questionId)
  if (flat) return optionsFromChoices(flat.config?.choices)
  for (const section of definition?.sections ?? []) {
    const inline = section?.questions?.find((entry) => entry?.id === questionId)
    if (inline) return optionsFromChoices(inline.config?.choices)
  }
  return { options: [], optionsAr: [] }
}

/**
 * The choices a select question carries.
 *
 * The stored definition is the source of truth: it is the only place both labels live. The mapped
 * options/optionsAr pair is the fallback for a response that carries no definition at all. (The
 * backend's journey mapper read config.options only, so a select saved by the builder came back
 * with no options and the author's answers vanished on reload.)
 */
export function questionChoices(
  question: { id: string; options?: string[] | null; optionsAr?: string[] | null },
  definition?: DefinitionChoices | null,
): { options: string[]; optionsAr: string[] } {
  const stored = choicesFromDefinition(definition, question.id)
  if (stored.options.length > 0) return stored
  return { options: question.options ?? [], optionsAr: question.optionsAr ?? [] }
}
