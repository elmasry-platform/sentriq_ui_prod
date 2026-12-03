import { SERVER_ERROR_TEXT } from "../inspections/server-error-text.ts"

/** The Check (validate) answer is HTTP 200 with a list of problems; an empty list means valid.
 *  Body shape is NOT confirmed by Backend: we accept an array, or { errors: [...] }, or { valid: true }.
 *  Anything else is "unclear": never shown as valid. */
/** Texts for check codes seen so far. AR is a machine draft for native review. Unknown codes are shown as the server sent them. */
const CHECK_TEXT: Record<string, { en: string; ar: string }> = {
  no_answerable_question: { en: "Add at least one question.", ar: "أضف سؤالاً واحداً على الأقل." },
}
export type CheckProblem = { code?: string; message?: string; where?: string }
export type CheckResult = { kind: "valid" } | { kind: "problems"; problems: CheckProblem[] } | { kind: "unclear" }

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined)
function one(x: unknown): CheckProblem {
  if (typeof x === "string") return { code: x }
  if (x && typeof x === "object") {
    const o = x as Record<string, unknown>
    return { code: str(o.code) ?? str(o.error), message: str(o.message), where: str(o.questionId) ?? str(o.question_id) ?? str(o.path) ?? str(o.field) }
  }
  return { message: String(x) }
}
export function readCheck(data: unknown): CheckResult {
  let list: unknown[] | undefined
  if (Array.isArray(data)) list = data
  else if (data && typeof data === "object") {
    const o = data as Record<string, unknown>
    if (Array.isArray(o.errors)) list = o.errors
    else if (o.valid === true && o.errors === undefined) return { kind: "valid" }
    if (list && o.valid === false && list.length === 0) return { kind: "unclear" }
    if (list && o.valid === true && list.length > 0) return { kind: "problems", problems: list.map(one) }
  }
  if (!list) return { kind: "unclear" }
  return list.length === 0 ? { kind: "valid" } : { kind: "problems", problems: list.map(one) }
}
/** One short line per problem, in the reader's language. Known code: our text. Unknown: the server's own text or code, never hidden. */
export function problemLine(p: CheckProblem, language: "en" | "ar"): string {
  const known = p.code ? (CHECK_TEXT[p.code]?.[language] ?? SERVER_ERROR_TEXT[p.code]?.[language]) : undefined
  const base = known ?? p.message ?? p.code ?? "?"
  return p.where ? `${base} (${p.where})` : base
}
