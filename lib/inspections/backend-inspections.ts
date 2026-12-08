import {
  emptyForm,
  evaluateConditions,
  evaluateFormula,
  getQuestionRuntimeStates,
  localizeAnswerError,
  roundCalculated,
  validateAnswer,
  type FormDefinition,
  type Question,
} from "../forms/domain.ts"
import {
  isOutcomeUnknown,
  pickTitle,
  toBuilderForm,
  verifyAfterUnknown,
  type FormRow,
  type Lang,
} from "../forms/backend-forms.ts"
import type { ApiFailure, ApiResult } from "../server/client.ts"
import type {
  InspectionDetail,
  InspectionFinding,
  InspectionHistoryEvent,
  InspectionListItem,
  InspectionReview,
  InspectionStatus,
  ReviewDecisionRequest,
  ReviewStage,
  SyncAnswersOp,
  SyncOp,
  SyncResponse,
  SyncResult,
  SyncStartOp,
  SyncSubmitOp,
} from "../server/contract-types.ts"
import { localDigits } from "../sentriq/format.ts"
import { serverErrorText } from "./server-error-text.ts"
import {
  changedQuestions,
  charCount,
  clampReply,
  MAX_REPLY_LENGTH,
  MIN_RETURN_REASON_LENGTH,
  resubmitCheck,
  type ReturnAnswer,
} from "./policy.ts"

export type {
  ApiFailure,
  ApiResult,
  FormDefinition,
  FormRow,
  InspectionDetail,
  InspectionFinding,
  InspectionHistoryEvent,
  InspectionListItem,
  InspectionReview,
  InspectionStatus,
  Lang,
  ReturnAnswer,
  ReviewDecisionRequest,
  ReviewStage,
  SyncOp,
  SyncResponse,
  SyncResult,
}
export {
  changedQuestions,
  charCount,
  clampReply,
  isOutcomeUnknown,
  MAX_REPLY_LENGTH,
  MIN_RETURN_REASON_LENGTH,
  pickTitle,
  resubmitCheck,
  serverErrorText,
  verifyAfterUnknown,
}

export const INSPECTION_LIST_LIMIT = 50

const MAX_TITLE_LENGTH = 300

export function isSelfInspection(
  detail: Pick<InspectionListItem, "inspectorId" | "inspectorMembershipId">,
  userId: string | null | undefined,
  membershipId: string | null | undefined,
): boolean {
  return (!!userId && detail.inspectorId === userId) || (!!membershipId && detail.inspectorMembershipId === membershipId)
}

export function canEditInspection(
  detail: Pick<InspectionListItem, "status" | "inspectorId" | "inspectorMembershipId">,
  userId: string | null | undefined,
  membershipId: string | null | undefined,
): boolean {
  return (detail.status === "draft" || detail.status === "returned") && isSelfInspection(detail, userId, membershipId)
}

export function canReviewInspection(
  detail: Pick<InspectionListItem, "status" | "inspectorId" | "inspectorMembershipId">,
  userId: string | null | undefined,
  membershipId: string | null | undefined,
): boolean {
  return (detail.status === "submitted" || detail.status === "in_review") && !isSelfInspection(detail, userId, membershipId)
}

export function answersArrayToMap(
  answers: Array<{ questionId: string; value: unknown }> | undefined,
): Record<string, unknown> {
  if (!Array.isArray(answers)) return {}
  const out: Record<string, unknown> = {}
  for (const item of answers) {
    if (item && typeof item.questionId === "string" && item.questionId) {
      out[item.questionId] = item.value
    }
  }
  return out
}

export function mapToAnswersArray(
  map: Record<string, unknown>,
  visibleIds?: Set<string>,
): Array<{ questionId: string; value: unknown }> {
  const out: Array<{ questionId: string; value: unknown }> = []
  for (const [questionId, value] of Object.entries(map)) {
    if (value === undefined) continue
    if (visibleIds && !visibleIds.has(questionId)) continue
    out.push({ questionId, value })
  }
  return out
}

export function buildStartOp(input: {
  tenantId: string
  templateId: string
  siteId: string
  title?: string
}): { inspectionId: string; op: SyncStartOp } {
  const inspectionId = crypto.randomUUID()
  const trimmedTitle = typeof input.title === "string" ? input.title.trim().slice(0, MAX_TITLE_LENGTH) : ""
  const op: SyncStartOp = {
    op: "start",
    clientOpId: crypto.randomUUID(),
    inspectionId,
    tenantId: input.tenantId,
    templateId: input.templateId,
    siteId: input.siteId,
    deviceNowAtSend: new Date().toISOString(),
    ...(trimmedTitle ? { title: trimmedTitle } : {}),
  }
  return { inspectionId, op }
}

export function buildAnswersOp(input: {
  tenantId: string
  inspectionId: string
  expectedRevision: number
  answers: Array<{ questionId: string; value: unknown }>
}): SyncAnswersOp {
  return {
    op: "answers",
    clientOpId: crypto.randomUUID(),
    inspectionId: input.inspectionId,
    tenantId: input.tenantId,
    expectedRevision: input.expectedRevision,
    answers: input.answers,
    deviceNowAtSend: new Date().toISOString(),
  }
}

export function buildSubmitOps(input: {
  tenantId: string
  inspectionId: string
  expectedRevision: number
  answers: Array<{ questionId: string; value: unknown }>
  confirmHiddenQuestionIds?: string[]
}): [SyncAnswersOp, SyncSubmitOp] {
  const answersOp = buildAnswersOp(input)
  const submitOp: SyncSubmitOp = {
    op: "submit",
    clientOpId: crypto.randomUUID(),
    inspectionId: input.inspectionId,
    tenantId: input.tenantId,
    expectedRevision: input.expectedRevision + 1,
    deviceNowAtSend: new Date().toISOString(),
    ...(input.confirmHiddenQuestionIds?.length ? { confirmHiddenQuestionIds: input.confirmHiddenQuestionIds } : {}),
  }
  return [answersOp, submitOp]
}

export function inspectSyncResult(
  res: SyncResponse,
):
  | { ok: true; inspectionId?: string; revision?: number }
  | { ok: false; reason: string; errors: Array<{ code: string; question_id?: string; detail?: string }> } {
  if (!res || !Array.isArray(res.results) || res.results.length === 0) {
    return { ok: false, reason: "server_no_result", errors: [] }
  }
  let inspectionId: string | undefined
  let revision: number | undefined
  for (const item of res.results) {
    if (item.status === "rejected") {
      return {
        ok: false,
        reason: item.reason || "database_error",
        errors: Array.isArray(item.errors) ? item.errors : [],
      }
    }
    if (item.inspectionId) inspectionId = item.inspectionId
    if (typeof item.revision === "number") revision = item.revision
  }
  return { ok: true, inspectionId, revision }
}

function normalizeTitleRecord(rawTitle: unknown): Record<string, string> {
  if (!rawTitle || typeof rawTitle !== "object" || Array.isArray(rawTitle)) return {}
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(rawTitle as Record<string, unknown>)) {
    if (typeof v === "string") out[k] = v
  }
  return out
}

function normalizeQuestion(raw: Question): Question {
  const titleObj = raw.title && typeof raw.title === "object" ? (raw.title as Record<string, unknown>) : {}
  const helpObj = raw.help && typeof raw.help === "object" ? (raw.help as Record<string, unknown>) : {}
  const rawScoring = raw.scoring && typeof raw.scoring === "object" && !Array.isArray(raw.scoring) ? raw.scoring : undefined
  const defaultScoring: Question["scoring"] = {
    weight: 1,
    included: raw.type !== "instruction",
    naAllowed: false,
    unknownAllowed: false,
    denominator: "answered",
  }
  return {
    ...raw,
    title: {
      en: typeof titleObj.en === "string" ? titleObj.en : "",
      ar: typeof titleObj.ar === "string" ? titleObj.ar : "",
    },
    help: {
      en: typeof helpObj.en === "string" ? helpObj.en : "",
      ar: typeof helpObj.ar === "string" ? helpObj.ar : "",
    },
    validation: raw.validation && typeof raw.validation === "object" && !Array.isArray(raw.validation) ? raw.validation : {},
    config: raw.config && typeof raw.config === "object" && !Array.isArray(raw.config) ? raw.config : {},
    conditions: Array.isArray(raw.conditions) ? raw.conditions : [],
    scoring: rawScoring
      ? {
          weight: typeof rawScoring.weight === "number" ? rawScoring.weight : defaultScoring.weight,
          included: typeof rawScoring.included === "boolean" ? rawScoring.included : defaultScoring.included,
          ...(rawScoring.passValue !== undefined ? { passValue: rawScoring.passValue } : {}),
          naAllowed: typeof rawScoring.naAllowed === "boolean" ? rawScoring.naAllowed : defaultScoring.naAllowed,
          unknownAllowed: typeof rawScoring.unknownAllowed === "boolean" ? rawScoring.unknownAllowed : defaultScoring.unknownAllowed,
          denominator: rawScoring.denominator === "all" ? "all" : "answered",
        }
      : defaultScoring,
  }
}

export function extractTemplateFromServer(raw: unknown): FormDefinition | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  const nested =
    r.snapshot && typeof r.snapshot === "object" && !Array.isArray(r.snapshot)
      ? (r.snapshot as Record<string, unknown>)
      : r
  const nestedDef =
    nested.definition && typeof nested.definition === "object" && !Array.isArray(nested.definition)
      ? (nested.definition as Record<string, unknown>)
      : null
  const topDef =
    r.definition && typeof r.definition === "object" && !Array.isArray(r.definition)
      ? (r.definition as Record<string, unknown>)
      : null
  const hasNestedDirectDef = Array.isArray(nested.sections) || Array.isArray(nested.questions)
  const hasTopDirectDef = Array.isArray(r.sections) || Array.isArray(r.questions)
  if (!nestedDef && !topDef && !hasNestedDirectDef && !hasTopDirectDef) return null

  const definition = nestedDef ?? topDef ?? (hasNestedDirectDef ? nested : r)
  const id =
    typeof r.formId === "string" && r.formId
      ? r.formId
      : typeof r.id === "string" && r.id
        ? r.id
        : typeof nested.formId === "string" && nested.formId
          ? nested.formId
          : typeof nested.id === "string" && nested.id
            ? nested.id
            : ""
  const nestedTitle = normalizeTitleRecord(nested.title)
  const topTitle = normalizeTitleRecord(r.title)
  const hasNonEmptyNestedTitle = Object.values(nestedTitle).some((v) => v.trim() !== "")
  const title = hasNonEmptyNestedTitle ? nestedTitle : Object.keys(topTitle).length > 0 ? topTitle : nestedTitle
  const category =
    typeof nested.category === "string" && nested.category
      ? nested.category
      : typeof r.category === "string" && r.category
        ? r.category
        : "Custom"
  const revision =
    typeof r.revision === "number"
      ? r.revision
      : typeof r.version === "number"
        ? r.version
        : typeof nested.revision === "number"
          ? nested.revision
          : typeof nested.version === "number"
            ? nested.version
            : 0

  const form = toBuilderForm({ id, title, category, revision, definition })
  const base = emptyForm()
  return {
    ...form,
    sections: (form.sections.length ? form.sections : base.sections).map((s, idx) => ({
      ...s,
      id: s.id || base.sections[0].id + "_" + idx,
      title: { en: s.title?.en ?? "", ar: s.title?.ar ?? "" },
      description: { en: s.description?.en ?? "", ar: s.description?.ar ?? "" },
      questionIds: Array.isArray(s.questionIds) ? s.questionIds : [],
    })),
    questions: form.questions.map(normalizeQuestion),
  }
}

export function latestReturnedContext(
  reviews: InspectionReview[],
): { reason: string | null; flaggedQuestionIds: string[]; stage: ReviewStage; at: string } | null {
  if (!Array.isArray(reviews)) return null
  for (let i = reviews.length - 1; i >= 0; i--) {
    const rev = reviews[i]
    if (rev && rev.decision === "returned") {
      return {
        reason: rev.reason ?? null,
        flaggedQuestionIds: Array.isArray(rev.flaggedQuestionIds) ? rev.flaggedQuestionIds : [],
        stage: rev.stage,
        at: rev.at,
      }
    }
  }
  return null
}

export function missingRequiredQuestionIds(
  form: FormDefinition,
  answers: Record<string, unknown>,
): string[] {
  const visible = evaluateConditions(form, answers)
  const states = getQuestionRuntimeStates(form, answers)
  const missing: string[] = []
  for (const question of form.questions) {
    if (!visible.has(question.id)) continue
    if (question.type === "instruction") continue
    const effectiveQuestion: Question = {
      ...question,
      required: states[question.id]?.required ?? question.required,
    }
    const rawVal = answers[question.id]
    if (question.type === "photo" || question.type === "file") {
      if (formatAnswerError(effectiveQuestion, rawVal, "en")) {
        missing.push(question.id)
      }
      continue
    }
    const val = question.type === "calculated"
      ? (rawVal ?? computeCalculatedAnswer(question, answers, form.questions))
      : rawVal
    if (validateAnswer(effectiveQuestion, val)) {
      missing.push(question.id)
    }
  }
  return missing
}

export async function verifyInspectionAfterUnknown(
  read: (id: string) => Promise<ApiResult<InspectionDetail>>,
  id: string,
  revisionBefore: number,
  expectedAfter: (row: { revision?: number; status?: string; currentStage?: string | null; inspectorMembershipId?: string }) => boolean,
): Promise<"applied" | "not_applied" | "unknown"> {
  if (revisionBefore === 0) {
    const r = await read(id)
    if (r.ok && r.data) return expectedAfter(r.data) ? "applied" : "unknown"
    if (!r.ok && r.status === 404) return "not_applied"
    return "unknown"
  }
  return verifyAfterUnknown(
    read as (id: string) => Promise<ApiResult<{ revision?: number } | undefined>>,
    id,
    revisionBefore,
    expectedAfter,
  )
}

export function formatAnswerError(question: Question, value: unknown, lang: Lang): string | undefined {
  if (question.type === "photo" || question.type === "file") {
    // An empty answer is a required-missing error when the question is required, and silent
    // when it is optional. Evidence refs are string ids; the Backend checks each ref's state
    // (accepted, not duplicate) when the answers op is submitted.
    const empty = value == null || value === "" || (Array.isArray(value) && value.length === 0)
    if (empty) return localizeAnswerError(question, value, lang)
    if (Array.isArray(value)) {
      if (value.every((x) => typeof x === "string")) {
        const maxFilesRaw = question.config?.maxFiles
        const maxFiles = maxFilesRaw != null ? Number(maxFilesRaw) : undefined
        if (maxFiles !== undefined && Number.isFinite(maxFiles) && value.length > maxFiles) {
          const msg = lang === "ar" ? `لا تختر أكثر من ${maxFiles} ملفات.` : `Choose no more than ${maxFiles} files.`
          return localDigits(msg, lang)
        }
        return undefined
      }
      return lang === "ar" ? "اختر ملفًا واحدًا أو أكثر." : "Choose one or more files."
    }
    return lang === "ar" ? "اختر ملفًا واحدًا أو أكثر." : "Choose one or more files."
  }
  const err = localizeAnswerError(question, value, lang)
  if (!err) return undefined
  return lang === "ar" ? localDigits(err, lang) : err
}

export function pickLocalizedText(
  text: { en?: string; ar?: string } | string | undefined | null,
  lang: Lang,
  fallback = "—",
): string {
  if (typeof text === "string") return text.trim() || fallback
  if (!text || typeof text !== "object") return fallback
  const other: Lang = lang === "en" ? "ar" : "en"
  const chosen = [text[lang], text[other]].find((v) => typeof v === "string" && v.trim() !== "")
  return chosen ? chosen.trim() : fallback
}

export function computeCalculatedAnswer(
  question: Question,
  answers: Record<string, unknown>,
  questions: Question[],
): string | null {
  try {
    const formula = String(question.config.formula ?? "")
    if (!formula.trim()) return null
    const raw = evaluateFormula(formula, answers, questions)
    const precision = Number(question.config.precision ?? 2)
    const rounding = (question.config.rounding as "half_up" | "half_even" | "truncate" | undefined) ?? "half_up"
    const rounded = roundCalculated(raw, precision, rounding)
    return Number.isFinite(rounded) ? rounded.toFixed(precision) : null
  } catch {
    return null
  }
}

export function formatAnswerDisplay(
  question: Question | undefined,
  value: unknown,
  lang: Lang,
  labels: { yes: string; no: string; na: string; unknownChoice: string },
): string {
  if (value === undefined || value === null || value === "") return "—"
  if (typeof value === "boolean") {
    if (question?.type === "boolean") {
      const yesLabel = pickLocalizedText(question.config.yesLabel as { en?: string; ar?: string } | undefined, lang, labels.yes)
      const noLabel = pickLocalizedText(question.config.noLabel as { en?: string; ar?: string } | undefined, lang, labels.no)
      return value ? yesLabel : noLabel
    }
    return value ? labels.yes : labels.no
  }
  if (question && (question.type === "single_select" || question.type === "multi_select")) {
    const choices = question.config.choices ?? []
    const ids = Array.isArray(value) ? value : [value]
    if (ids.length === 0) return "—"
    return ids
      .map((id) => {
        const found = choices.find((c) => c.id === id)
        return found ? pickLocalizedText(found.label, lang, String(id)) : `${labels.unknownChoice} (${String(id)})`
      })
      .join(", ")
  }
  if (Array.isArray(value)) {
    return value.length === 0 ? "—" : value.map((item) => String(item)).join(", ")
  }
  if (typeof value === "number") {
    return localDigits(String(value), lang)
  }
  return String(value)
}

export function extractSiteIds(
  capsSiteIds: string[],
  rows: Array<Pick<InspectionListItem, "siteId">>,
  previous: string[] = [],
): string[] {
  const set = new Set<string>()
  for (const s of capsSiteIds) if (typeof s === "string" && s.trim()) set.add(s)
  for (const s of previous) if (typeof s === "string" && s.trim()) set.add(s)
  for (const r of rows) if (typeof r.siteId === "string" && r.siteId.trim()) set.add(r.siteId)
  return [...set].sort()
}

export function filterInspectionRows(
  rows: InspectionListItem[],
  search: string,
): InspectionListItem[] {
  const q = search.trim().toLowerCase()
  if (!q) return rows
  return rows.filter(
    (r) =>
      (r.title ?? "").toLowerCase().includes(q) ||
      (r.siteId ?? "").toLowerCase().includes(q) ||
      (r.id ?? "").toLowerCase().includes(q),
  )
}

export function priorityText(priority: InspectionFinding["priority"], lang: Lang): string {
  const map: Record<InspectionFinding["priority"], { en: string; ar: string }> = {
    low: { en: "Low", ar: "منخفضة" },
    medium: { en: "Medium", ar: "متوسطة" },
    high: { en: "High", ar: "عالية" },
    critical: { en: "Critical", ar: "حرجة" },
  }
  return map[priority]?.[lang] ?? priority
}

export function findingStatusText(status: InspectionFinding["status"], lang: Lang): string {
  const map: Record<InspectionFinding["status"], { en: string; ar: string }> = {
    open: { en: "Open", ar: "مفتوحة" },
    action_created: { en: "Action created", ar: "تم إنشاء إجراء" },
    resolved: { en: "Resolved", ar: "محلولة" },
  }
  return map[status]?.[lang] ?? status
}

export function historyEventText(event: InspectionHistoryEvent["event"], lang: Lang): string {
  const map: Record<InspectionHistoryEvent["event"], { en: string; ar: string }> = {
    submitted: { en: "Submitted", ar: "تم الإرسال" },
    stage_approved: { en: "Stage approved", ar: "تم اعتماد المرحلة" },
    approved: { en: "Approved", ar: "معتمد" },
    returned: { en: "Returned", ar: "مُعاد" },
    resubmitted: { en: "Resubmitted", ar: "تمت إعادة الإرسال" },
    reassigned: { en: "Reassigned", ar: "تمت إعادة الإسناد" },
  }
  return map[event]?.[lang] ?? event
}
