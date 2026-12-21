/**
 * The definition the database stores, rebuilt from the sections the builder edits.
 *
 * The two shapes are not the same and were never meant to be: the builder works on
 * {titleEn, titleAr, questions[]} because that is what it renders, and the definition keeps one flat
 * questions list beside the sections that name their question ids. Both the save and the validate
 * routes take the definition, so this is the one place that turns one into the other - including the
 * field-type names and the config each type must carry to pass private.validate_form_definition.
 *
 * It lives beside the type vocabulary and imports nothing at runtime, so the rules that decide
 * whether a form is saveable can be tested on their own.
 */

import { choicesFor, defaultChoices, definitionFieldType, isChoiceType } from "./field-types.ts"

/** A question as the builder holds it (the structural part of FormQuestion this needs). */
export interface DefinitionQuestionInput {
  id: string
  fieldType: string
  promptEn: string
  promptAr?: string | null
  helpEn?: string | null
  helpAr?: string | null
  required: boolean
  options?: string[] | null
  optionsAr?: string[] | null
  autoFlagOnUnsafe: boolean
  defaultFindingSeverity?: string | null
  conditionalRule?: unknown
  scoringWeight?: number | null
}

/** A section as the builder holds it (the structural part of FormSection this needs). */
export interface DefinitionSectionInput {
  id: string
  titleEn: string
  titleAr?: string | null
  descriptionEn?: string | null
  descriptionAr?: string | null
  isRepeatingGroup?: boolean
  questions?: DefinitionQuestionInput[]
}

/**
 * The config each type must carry, or the database refuses the definition:
 * choices for a select (two, each labelled in both languages), a maxLength for text, a precision
 * for decimal, and file limits inside the database's own ceilings (photo 10 MB, file 25 MB).
 */
export function configFor(question: DefinitionQuestionInput, type: string): Record<string, unknown> {
  const config: Record<string, unknown> = { findingOn: question.autoFlagOnUnsafe === true }
  if (question.defaultFindingSeverity) config.findingSeverity = question.defaultFindingSeverity
  if (isChoiceType(type)) {
    const rows = choicesFor(question.options, question.optionsAr)
    const choices = (rows.length > 0 ? rows : defaultChoices()).map((choice, index) => ({
      id: `choice_${index + 1}`,
      label: { en: choice.en, ar: choice.ar },
    }))
    config.choices = choices
    // Kept beside the choices: the backend's journey mapper has always read config.options, and the
    // Arabic half rides along so a form read back through it still shows both languages.
    config.options = choices.map((choice) => choice.label.en)
    config.optionsAr = choices.map((choice) => choice.label.ar)
  }
  if (type === "short_text") config.maxLength = 160
  if (type === "long_text") config.maxLength = 2000
  if (type === "decimal") config.precision = 2
  if (type === "photo") {
    config.maxFiles = 1
    config.maxBytes = 5242880
    config.mimeTypes = ["image/jpeg", "image/png"]
  }
  if (type === "file") {
    config.maxFiles = 1
    config.maxBytes = 10485760
    config.mimeTypes = ["application/pdf"]
  }
  if (type === "attestation") config.statement = { en: "I confirm this information is accurate.", ar: "أؤكد دقة هذه المعلومات." }
  return config
}

export function definitionFromSections(sections: DefinitionSectionInput[]): Record<string, unknown> {
  const questions = sections.flatMap((section) =>
    (section.questions ?? []).map((question) => {
      const type = definitionFieldType(question.fieldType)
      return {
        id: question.id,
        title: { en: question.promptEn, ar: question.promptAr || question.promptEn },
        help: { en: question.helpEn ?? "", ar: question.helpAr ?? "" },
        type,
        required: question.required === true,
        config: configFor(question, type),
        scoring: { weight: question.scoringWeight ?? 1, included: true, naAllowed: false, denominator: "answered", unknownAllowed: false },
        sectionId: section.id,
        conditions: question.conditionalRule ? [question.conditionalRule] : [],
        validation: {},
      }
    }),
  )
  return {
    sections: sections.map((section) => ({
      id: section.id,
      title: { en: section.titleEn, ar: section.titleAr || section.titleEn },
      description: { en: section.descriptionEn ?? "", ar: section.descriptionAr ?? "" },
      questionIds: (section.questions ?? []).map((question) => question.id),
      ...(section.isRepeatingGroup ? { isRepeatingGroup: true } : {}),
    })),
    questions,
    // reviewStages is deliberately absent: the database takes a stage COUNT (0-3) or nothing, and the builder does not
    // edit it, so writing an empty list here made every save fail with review_stages_invalid.
  }
}
