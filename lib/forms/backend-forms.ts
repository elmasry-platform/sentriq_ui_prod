import { emptyForm, type FormDefinition, type FormSection, type Question } from "./domain.ts"
import type { ApiResult, ApiFailure } from "../server/client.ts"

// Real Backend path for Forms (portal screen). Pure helpers, no network of their own: the screen passes a client.
// Shapes follow Backend's response-shape doc (4166589a, TEST catalog read of 3:22 PM) and route doc rev 2 (DRAFT). Only mock-tested here.

export type FormRow = {
  id: string; workspaceId: string; title: Record<string, string>; category: string; status: string; revision: number
  definition: Record<string, unknown>; ownerMembershipId: string; updatedAt: string; languages: string[]
  changeNote: string | null; returnReason: string | null; submittedBy: string | null; submittedAt: string | null; lastEditedBy: string | null
}
export type Lang = "en" | "ar"

/** Title in the reader's language, then the other one, then a plain fallback. Never empty. */
export function pickTitle(row: Pick<FormRow, "title">, lang: Lang, fallback = "—"): string {
  const t = row.title ?? {}
  const other = lang === "en" ? "ar" : "en"
  return [t[lang], t[other], ...Object.values(t)].find((v) => typeof v === "string" && v.trim() !== "")?.trim() ?? fallback
}

/** Counts for a one-line summary. The server definition is read defensively: any shape is accepted, missing parts count as 0. */
export function definitionSummary(definition: unknown): { sections: number; questions: number } {
  const d = (definition && typeof definition === "object" ? definition : {}) as { sections?: unknown; questions?: unknown }
  return { sections: Array.isArray(d.sections) ? d.sections.length : 0, questions: Array.isArray(d.questions) ? d.questions.length : 0 }
}

/** Status shown to people. Unknown server status shows as is (never hidden). */
export const KNOWN_STATUS = ["draft", "in_approval", "published", "retired", "archived"] as const
export const statusKnown = (s: string): boolean => (KNOWN_STATUS as readonly string[]).includes(s)

/** Which buttons to offer. The server is the judge (403, 409 form_status_transition_not_allowed, form_approver_must_differ_from_author...); this only avoids offering the obviously wrong one.
 *  Backend void-RPC fix is live on staging (Main, 5:17 PM): submit, return and status answer 204 with an empty body. */
export type FormActions = { edit: boolean; validate: boolean; submit: boolean; approve: boolean; returnBack: boolean; retire: boolean; unretire: boolean; clone: boolean; versions: boolean }
export function allowedActions(row: Pick<FormRow, "status">): FormActions {
  const s = row.status
  return {
    edit: s === "draft", validate: s === "draft", submit: s === "draft",
    approve: s === "in_approval", returnBack: s === "in_approval",
    retire: s === "published", unretire: s === "retired",
    clone: true, versions: true,
  }
}
/** Submit needs a change note, return and retire need a reason. The server also checks (422 form_return_reason_required). Whitespace-only is empty. */
export const cleanText = (v: string): string => v.trim()
export const textRequired = (v: string): boolean => cleanText(v) === ""
/** Retire needs a reason of 5 or more characters (Backend, 422 form_reason_required). Checked here so the person is told before the call. */
export const MIN_RETIRE_REASON = 5
export const reasonTooShort = (v: string): boolean => cleanText(v).length < MIN_RETIRE_REASON
/** What the form must look like after a write, for the re-read after an unknown outcome. */
export const appliedAfter = {
  submit: (x: { status?: string }) => x.status !== undefined && x.status !== "draft",
  return: (x: { status?: string }) => x.status !== undefined && x.status !== "in_approval",
  retire: (x: { status?: string }) => x.status === "retired",
  unretire: (x: { status?: string }) => x.status === "published",
}

export type NewFormInput = { titleEn: string; titleAr: string; category: string }
export type NewFormError = "title_required" | "category_too_long"
export function checkNewForm(input: NewFormInput): NewFormError | null {
  if (!input.titleEn.trim() && !input.titleAr.trim()) return "title_required"
  if (input.category.trim().length > 100) return "category_too_long"
  return null
}
/** Body for POST /v1/forms and /v1/forms/validate. The definition is the builder's own empty form (one section, no questions) without the parts the server keeps as columns. */
export function buildFormBody(input: NewFormInput) {
  const base = emptyForm()
  const title: Record<string, string> = {}
  if (input.titleEn.trim()) title.en = input.titleEn.trim()
  if (input.titleAr.trim()) title.ar = input.titleAr.trim()
  const { title: _t, category: _c, id: _i, draftId: _d, status: _s, revision: _r, modifiedAt: _m, publishedVersions: _p, ...definition } = base
  void _t; void _c; void _i; void _d; void _s; void _r; void _m; void _p
  return { title, category: input.category.trim() || "Custom", languages: Object.keys(title), definition: definition as Record<string, unknown> }
}

/** After a write whose outcome is unknown (timeout, offline, 504 database_timeout) the screen must NOT say "failed". It re-reads the record and compares the revision. */
export type RereadVerdict = "applied" | "not_applied" | "unknown"
export type Reader = (id: string) => Promise<ApiResult<{ revision?: number } | undefined>>
export async function verifyAfterUnknown(read: Reader, id: string, revisionBefore: number, expectedAfter: (row: { revision?: number; status?: string }) => boolean): Promise<RereadVerdict> {
  const r = await read(id)
  if (!r.ok || !r.data) return "unknown"
  const row = r.data as { revision?: number; status?: string }
  if (expectedAfter(row)) return "applied"
  return typeof row.revision === "number" && row.revision === revisionBefore ? "not_applied" : "unknown"
}
export const isOutcomeUnknown = (r: ApiResult<unknown>): r is ApiFailure => !r.ok && (r.outcomeUnknown === true || r.code === "database_timeout")

/** Compare answer. Real body shape is NOT known (Backend captured only the request; no body for two different versions). Tolerant: a boolean `identical` is read; anything else is "unreadable" and the screen says so. */
export type CompareVerdict = "same" | "different" | "unreadable"
export function readCompare(data: unknown): CompareVerdict {
  if (data && typeof data === "object" && typeof (data as { identical?: unknown }).identical === "boolean") return (data as { identical: boolean }).identical ? "same" : "different"
  return "unreadable"
}
/** Version numbers for the compare pickers, newest first. Rows without an integer version are skipped. */
export function versionNumbers(rows: Record<string, unknown>[]): number[] {
  return rows.map((r) => r.version).filter((v): v is number => Number.isInteger(v)).sort((a, b) => b - a)
}

/** The person who sent this form for approval or last edited it cannot approve it (server rule). Ids are auth user ids (Backend). Unknown own id: false, the server still refuses. */
export function isOwnWork(row: Pick<FormRow, "submittedBy" | "lastEditedBy">, userId: string | null | undefined): boolean {
  return !!userId && (row.submittedBy === userId || row.lastEditedBy === userId)
}
/** Question ids that were added, removed or changed between two versions, read defensively from the compare answer. Body shape beyond `identical` is not typed by Backend: strings, or objects with id / questionId / question_id / key. Anything else is skipped. */
export type CompareDetail = { added: string[]; removed: string[]; changed: string[] }
export function readCompareDetail(data: unknown): CompareDetail | null {
  if (!data || typeof data !== "object") return null
  const o = data as Record<string, unknown>
  const ids = (v: unknown): string[] => !Array.isArray(v) ? [] : v.flatMap((x) => {
    if (typeof x === "string" && x) return [x]
    if (x && typeof x === "object") { const r = x as Record<string, unknown>; const id = r.id ?? r.questionId ?? r.question_id ?? r.key; return typeof id === "string" && id ? [id] : [] }
    return []
  })
  const d = { added: ids(o.added), removed: ids(o.removed), changed: ids(o.changed) }
  return d.added.length + d.removed.length + d.changed.length ? d : null
}

/** Question id -> localized title lookup for compare diffs and summaries. Reads definition defensively. */
export function questionTitleMap(definition: unknown, lang: Lang): Record<string, string> {
  const d = (definition && typeof definition === "object" ? definition : {}) as { questions?: unknown }
  if (!Array.isArray(d.questions)) return {}
  const other = lang === "en" ? "ar" : "en"
  const out: Record<string, string> = {}
  for (const item of d.questions) {
    if (!item || typeof item !== "object") continue
    const row = item as { id?: unknown; title?: unknown }
    if (typeof row.id !== "string" || !row.id) continue
    const t = (row.title && typeof row.title === "object" ? row.title : {}) as Record<string, unknown>
    const label = [t[lang], t[other], ...Object.values(t)].find((v): v is string => typeof v === "string" && v.trim() !== "")?.trim()
    if (label) out[row.id] = label
  }
  return out
}

/** Builder form from a server row. The server keeps title, category, id, status and revision as columns; the rest is the definition. */
export function toBuilderForm(row: Pick<FormRow, "id" | "title" | "category" | "revision" | "definition">): FormDefinition {
  const base = emptyForm()
  const d = (row.definition && typeof row.definition === "object" ? row.definition : {}) as Partial<FormDefinition>
  const rawSections = Array.isArray(d.sections)
    ? (d.sections as unknown[]).filter((s): s is Partial<FormSection> => Boolean(s && typeof s === "object" && !Array.isArray(s)))
    : []
  const sections: FormSection[] = rawSections.length
    ? rawSections.map((s, idx) => {
        const title = s.title && typeof s.title === "object" ? (s.title as Record<string, unknown>) : {}
        const desc = s.description && typeof s.description === "object" ? (s.description as Record<string, unknown>) : {}
        return {
          ...s,
          id: typeof s.id === "string" && s.id ? s.id : `${base.sections[0].id}_${idx}`,
          title: {
            en: typeof title.en === "string" ? title.en : "",
            ar: typeof title.ar === "string" ? title.ar : "",
          },
          description: {
            en: typeof desc.en === "string" ? desc.en : "",
            ar: typeof desc.ar === "string" ? desc.ar : "",
          },
          questionIds: Array.isArray(s.questionIds)
            ? s.questionIds.filter((qid): qid is string => typeof qid === "string")
            : [],
        }
      })
    : base.sections
  const rawQuestions = Array.isArray(d.questions)
    ? (d.questions as unknown[]).filter((q): q is Partial<Question> => Boolean(q && typeof q === "object" && !Array.isArray(q)))
    : []
  const questions: Question[] = rawQuestions.map((q) => {
    const title = q.title && typeof q.title === "object" ? (q.title as Record<string, unknown>) : {}
    const help = q.help && typeof q.help === "object" ? (q.help as Record<string, unknown>) : {}
    const defaultScoring: Question["scoring"] = {
      weight: 1,
      included: q.type !== "instruction",
      naAllowed: false,
      unknownAllowed: false,
      denominator: "answered",
    }
    const rawScoring = q.scoring && typeof q.scoring === "object" && !Array.isArray(q.scoring) ? q.scoring : null
    return {
      ...(q as Question),
      id: typeof q.id === "string" ? q.id : "",
      sectionId: typeof q.sectionId === "string" && q.sectionId ? q.sectionId : sections[0].id,
      required: Boolean(q.required),
      title: {
        en: typeof title.en === "string" ? title.en : "",
        ar: typeof title.ar === "string" ? title.ar : "",
      },
      help: {
        en: typeof help.en === "string" ? help.en : "",
        ar: typeof help.ar === "string" ? help.ar : "",
      },
      validation: q.validation && typeof q.validation === "object" && !Array.isArray(q.validation) ? q.validation : {},
      config: q.config && typeof q.config === "object" && !Array.isArray(q.config) ? q.config : {},
      conditions: Array.isArray(q.conditions) ? q.conditions : [],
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
  })
  return {
    ...base,
    ...d,
    sections,
    questions,
    id: row.id, draftId: base.draftId, status: "Draft", revision: typeof row.revision === "number" ? row.revision : 0, publishedVersions: [],
    title: { en: row.title?.en ?? "", ar: row.title?.ar ?? "" },
    category: row.category || "Custom",
  }
}

/** Body for PUT of a form from the builder: title, category and languages as columns, everything else as the definition. */
export function fromBuilderForm(form: FormDefinition, expectedRevision: number) {
  const { title: _t, category: _c, id: _i, draftId: _d, status: _s, revision: _r, modifiedAt: _m, publishedVersions: _p, nextDraft: _n, archivedFrom: _a, ...definition } = form
  void _t; void _c; void _i; void _d; void _s; void _r; void _m; void _p; void _n; void _a
  const title: Record<string, string> = {}
  if (form.title.en.trim()) title.en = form.title.en.trim()
  if (form.title.ar.trim()) title.ar = form.title.ar.trim()
  return { title, category: form.category.trim() || "Custom", definition: definition as Record<string, unknown>, languages: Object.keys(title), expectedRevision }
}

export type BuilderSaveResult = { ok: boolean; message?: string; revision?: number }
export type BuilderSave = (form: FormDefinition) => Promise<BuilderSaveResult>
