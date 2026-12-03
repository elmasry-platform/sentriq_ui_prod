// Product rules that are still open or may change. Each one lives here only, so a decision changes one line.
// Frontend and backend must agree on these. Anything marked "default" is not final.

/** What happens to an answer when its question becomes hidden by a rule. Default. */
export const HIDDEN_ANSWER_RULE: "keep_on_device_exclude_from_submission" | "clear" = "keep_on_device_exclude_from_submission"

/** Where a returned inspection goes after the inspector resubmits. Option 3 (hybrid):
 *  resume at the returning stage only if every change (answer, evidence or finding) is on a flagged question, otherwise restart at stage 1.
 *  The client result is a preview only. The server decides. */
export const RETURN_RULE = "hybrid" as const

export type ReturnAnswer = { questionId: string; value: unknown }
export type ReturnPath = { path: "resume" | "restart"; stage: string; changedQuestionIds: string[]; changedFlagged: string[]; changedUnflagged: string[] }

const isBlank = (v: unknown) => v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0)
const canon = (v: unknown): string => {
  if (isBlank(v)) return "~"
  if (Array.isArray(v)) return JSON.stringify(v.map((x) => canon(x)).sort()) // same choices in another order = same answer
  if (v && typeof v === "object") return JSON.stringify(Object.keys(v as object).sort().map((k) => [k, canon((v as Record<string, unknown>)[k])]))
  return typeof v === "string" ? `s:${v.trim()}` : `${typeof v}:${String(v)}`
}
/** Question ids whose answer differs. Change and revert = no change. Order of multi-choice values does not matter. */
export function changedAnswers(before: ReturnAnswer[], after: ReturnAnswer[]): string[] {
  const a = new Map(before.map((r) => [r.questionId, canon(r.value)])), b = new Map(after.map((r) => [r.questionId, canon(r.value)]))
  return [...new Set([...a.keys(), ...b.keys()])].filter((id) => (a.get(id) ?? "~") !== (b.get(id) ?? "~")).sort()
}
/** A finding as the comparison sees it. Evidence on a finding = its photo names. Ids and timestamps do not count. */
export type ReturnFinding = { questionId: string; title: string; description: string; priority: string; photoName?: string; photos?: { name: string; size?: number; sha256?: string; ref?: string }[] }
/** Photo identity (REVIEW 354): sha256 of the bytes, else the server evidence id, else name + size. A file NAME alone is never identity. Re-adding the same bytes is not a change.
 *  The runner does not compute sha256 yet (UI gap): until it does, identity falls back to ref, then name + size. */
export const photoIdentity = (p: { name: string; size?: number; sha256?: string; ref?: string }): string => p.sha256 ? `sha256:${p.sha256}` : p.ref ? `ref:${p.ref}` : `file:${p.name}:${p.size ?? ""}`
const findingKey = (f: ReturnFinding) => JSON.stringify([f.title.trim(), f.description.trim(), f.priority, (f.photos?.length ? f.photos.map(photoIdentity) : f.photoName ? [`file:${f.photoName}:`] : []).sort()])
const findingsByQuestion = (list: ReturnFinding[]) => { const m = new Map<string, string>(); for (const f of list) m.set(f.questionId, JSON.stringify([...(m.has(f.questionId) ? JSON.parse(m.get(f.questionId)!) : []), findingKey(f)].sort())); return m }
/** Question ids whose findings differ (added, removed or edited, including their photos). */
export function changedFindings(before: ReturnFinding[], after: ReturnFinding[]): string[] {
  const a = findingsByQuestion(before), b = findingsByQuestion(after)
  return [...new Set([...a.keys(), ...b.keys()])].filter((id) => (a.get(id) ?? "") !== (b.get(id) ?? "")).sort()
}
/** The ONE comparison for the return rule: answers, evidence (answers of photo/file questions) and findings. Per question id. */
export function changedQuestions(before: { answers: ReturnAnswer[]; findings?: ReturnFinding[] }, after: { answers: ReturnAnswer[]; findings?: ReturnFinding[] }): string[] {
  return [...new Set([...changedAnswers(before.answers, after.answers), ...changedFindings(before.findings ?? [], after.findings ?? [])])].sort()
}
/** `returned` must be the LATEST submitted version (a second return compares against the first resubmission). */
export function returnPath(input: { returnedStage: string; firstStage: string; flaggedQuestionIds: string[]; returned: ReturnAnswer[]; resubmitted: ReturnAnswer[]; returnedFindings?: ReturnFinding[]; resubmittedFindings?: ReturnFinding[] }): ReturnPath {
  const changedQuestionIds = changedQuestions({ answers: input.returned, findings: input.returnedFindings }, { answers: input.resubmitted, findings: input.resubmittedFindings })
  const flagged = new Set(input.flaggedQuestionIds)
  const changedFlagged = changedQuestionIds.filter((id) => flagged.has(id)), changedUnflagged = changedQuestionIds.filter((id) => !flagged.has(id))
  const resume = changedUnflagged.length === 0 // nothing changed also resumes
  return { path: resume ? "resume" : "restart", stage: resume ? input.returnedStage : input.firstStage, changedQuestionIds, changedFlagged, changedUnflagged }
}

/** Resubmission after a return needs a REAL correction. With flagged questions: at least one flagged question must really change (answer, evidence or finding);
 *  changes only on unflagged questions are not enough. With no flagged questions: any real change. A written reply is only an optional note and never allows the send alone. */
export type ResubmitCheck = "ok" | "no_change" | "only_unflagged"
export function resubmitCheck(flaggedQuestionIds: string[], changedQuestionIds: string[]): ResubmitCheck {
  if (changedQuestionIds.length === 0) return "no_change"
  if (flaggedQuestionIds.length === 0) return "ok"
  return changedQuestionIds.some((id) => flaggedQuestionIds.includes(id)) ? "ok" : "only_unflagged"
}

/** GPS questions accept typed coordinates only when the form allows it (config.manualEntry === true). Default. */
export const GPS_MANUAL_ENTRY_NEEDS_FORM_FLAG = true

/** Digits follow the display language: Arabic-Indic in Arabic, 0123 in English. One switch for every number, date, time, percent and counter.
 *  API and DB always carry ASCII digits: typed Arabic-Indic digits are turned into ASCII before validation and storage (normalizeDigits). Codes and ids (INS-2026-4459) stay ASCII (open question). */
export const AR_DIGITS: "western" | "arabic_indic" = "arabic_indic"

/** Shortest reason a reviewer must give when returning. */
export const MIN_RETURN_REASON_LENGTH = 5

/** A queued submission older than this is dropped from the device queue (answers stay in the draft). Covers a session that ended without a sign out. */
export const OUTBOX_MAX_AGE_DAYS = 14
/** Anything that expires is WARNED BEFORE it is deleted. The warning starts this many days before. Blocked, held and conflict entries are never purged. */
export const OUTBOX_WARN_DAYS = 3

/** Length of a written reply in characters a person sees (code points, trimmed). Not UTF-16 units: an emoji counts 1. The server must count the same way. */
/** Same rule as the DB: code points after removing ALL whitespace (tabs, NBSP, newlines) and zero-width characters (U+200B-200D, U+2060, U+FEFF). "a b c" = 3. One rule for reasons, change notes and the unchanged reply. */
export const charCount = (text: string | undefined) => [...(text ?? "").replace(/[\s\u00A0\u1680\u2000-\u200D\u2028\u2029\u202F\u205F\u2060\u3000\uFEFF]/g, "")].length

/** Same value as MIN_UNCHANGED_REPLY in repository.ts (kept apart so policy.ts has no imports). */
export const MIN_UNCHANGED_REPLY_LENGTH = 10
/** Backend limit: a sync batch with a submit reply over 2000 characters (or not a string) is refused whole with 400 reply_invalid. Counted as JS string length (UTF-16 units). */
export const MAX_REPLY_LENGTH = 2000
/** Removes every lone surrogate (high or low, anywhere). A lone surrogate makes the database jsonb cast fail. Valid pairs (emoji) stay. */
export const stripLoneSurrogates = (text: string): string => text.replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, "")
/** Field value AND sent value: strips lone surrogates anywhere, then cuts to the limit without splitting an emoji. */
export const clampReply = (text: string): string => {
  const clean = stripLoneSurrogates(text)
  return stripLoneSurrogates(clean.length <= MAX_REPLY_LENGTH ? clean : clean.slice(0, MAX_REPLY_LENGTH))
}

/** How hidden questions are evaluated. Server (M03 sync) = "single_pass": visibility comes from the RAW answers, including answers of questions that are
 *  themselves hidden, one pass, no chaining (a stale value in hidden A keeps B visible). "chained" was the earlier UI behaviour. */
export const HIDDEN_EVAL: "single_pass" | "chained" = "single_pass"

/** Evidence limits, brief EV-2: 10 MB per image, 25 MB per file, 100 MB per submission. No video. */
// Server note: 1 MB = 1,048,576 bytes (1024 * 1024). Exactly at the limit is accepted, one byte over is rejected.
export const EVIDENCE_IMAGE_MAX_MB = 10
export const EVIDENCE_FILE_MAX_MB = 25
export const EVIDENCE_TOTAL_MAX_MB = 100
/** Temporary limit: 20 files per inspection (photos and files, answers and flags together). The same number in DB, Backend and UI. The server enforces it too. */
export const EVIDENCE_MAX_FILES_PER_INSPECTION = 20
/** Signed evidence links live 10 minutes (brief EV-5). The server issues and enforces it; this is the number the client message uses. */
export const EVIDENCE_LINK_MINUTES = 10

/** Allowlist (brief EV-1: JPG, JPEG, PNG, PDF only. HEIC is not allowed. No webp). The extension of the cleaned name decides. Server side (M05) checks the real file signature. */
export const EVIDENCE_PHOTO_EXT = ["jpg", "jpeg", "png"] as const // HEIC and HEIF names and mimes are refused
export const EVIDENCE_FILE_EXT = ["pdf"] as const
/** The file picker's accept list: exactly the allowed types, nothing broader (no image/*, no *\/*). */
export const EVIDENCE_PHOTO_ACCEPT = ".jpg,.jpeg,.png,image/jpeg,image/png"
export const EVIDENCE_PHOTO_MIME = ["image/jpeg", "image/png"] as const
export const EVIDENCE_FILE_MIME = ["application/pdf"] as const
export const EVIDENCE_FILE_ACCEPT = ".pdf,application/pdf"
/** Archives (zip, 7z) are refused in the UI for now. Server decision in M05. */
export const EVIDENCE_ARCHIVES_ALLOWED = false
export const EVIDENCE_ARCHIVE_EXT = ["zip", "7z"] as const

/** The server has no field for findings (flags) until DE builds one, and after 062 findings still have no sync path: keep false.
 *  The outbox holds an entry with findings instead of sending it (it would be dropped silently). */
export const SERVER_ACCEPTS_FINDINGS = false
/** The 10-character "nothing changed" reply: set true once DE's 062 is applied. While false, the outbox holds an entry with a reply. */
export const SERVER_ACCEPTS_REPLY = false

/** A flag with severity "critical" forces at least one review stage for that record, whatever the template chain says (C2-16, C3-1).
 *  UI preview only: the server decides and enforces it (DE 062). A flag is still a marker: it never creates a corrective action. */
export const CRITICAL_FLAG_MIN_REVIEW_STAGES = 1
export const minReviewStages = (templateStages: number, findings: { priority: string }[]): number => (findings.some((f) => f.priority === "critical") ? Math.max(templateStages, CRITICAL_FLAG_MIN_REVIEW_STAGES) : templateStages)

/** Critical flag, 0 review stages on the template, and the company has no eligible Default Reviewer: the send is BLOCKED (decision 28 Nov).
 *  With 0 stages a critical flag goes to the company's Default Reviewer Role; if there is none the person must be told, not left with a lost flag.
 *  UI preview only: the server decides. `routing` is unknown (undefined) until the real company data is wired: then nothing is blocked here. */
export type ReviewRouting = { templateStages: number; defaultReviewerValid: boolean }
/** Default Reviewer: ANY member who holds the final_reviewer permission, has an active membership in the same company,
 *  has access to the inspection's site, and is NOT the inspector and NOT the one who submitted. No new role: the 9 existing roles stay. If nobody qualifies the send is blocked.
 *  UI preview only: the real member list and the check are the server's. */
export type CompanyMember = { id: string; companyId: string; active: boolean; permissions: string[]; siteIds: string[] }
export const FINAL_REVIEWER_PERMISSION = "final_reviewer"
export const eligibleDefaultReviewers = (members: CompanyMember[], ctx: { companyId: string; siteId: string; inspectorId: string; submitterId?: string }): CompanyMember[] =>
  members.filter((m) => m.active && m.companyId === ctx.companyId && m.permissions.includes(FINAL_REVIEWER_PERMISSION) && m.siteIds.includes(ctx.siteId) && m.id !== ctx.inspectorId && m.id !== ctx.submitterId)
export const defaultReviewerValid = (members: CompanyMember[], ctx: Parameters<typeof eligibleDefaultReviewers>[1]): boolean => eligibleDefaultReviewers(members, ctx).length > 0
export const criticalSendBlocked = (routing: ReviewRouting | undefined, findings: { priority: string }[]): boolean =>
  !!routing && routing.templateStages === 0 && !routing.defaultReviewerValid && findings.some((f) => f.priority === "critical")

/** The server gets file NAMES only until M05 uploads and confirms each file. Until then the bytes on the device are the only copy: do NOT wipe them after a
 *  submit. Set true only when M05 confirms every file. Sign out still wipes (and warns when files wait). */
export const EVIDENCE_UPLOADED_BEFORE_WIPE = false
export const wipeFilesAfterSubmit = (outcome: string): boolean => outcome === "submitted" && EVIDENCE_UPLOADED_BEFORE_WIPE

/** Review chain length (C3-1): 0 to 3 stages, set on the template and frozen at publish. Default 3 keeps today's behaviour (reviewer_1, reviewer_2, final).
 *  A critical flag forces at least one stage (CRITICAL_FLAG_MIN_REVIEW_STAGES). DE builds the server side (062); the DB error name is review_stages_invalid. */
export const DEFAULT_REVIEW_STAGES = 3
export const MAX_REVIEW_STAGES = 3
export const isValidReviewStages = (value: unknown): value is 0 | 1 | 2 | 3 => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MAX_REVIEW_STAGES

/** C2-14 clock skew. The server time is the time of record; the device time is stored beside it. A gap bigger than this is FLAGGED (a note only, never a block).
 *  5 minutes is a default, not final. The server will compute the real skew; this is a UI preview with mock time. */
export const CLOCK_SKEW_FLAG_MINUTES = 5

/** Minimum time the "sending" state stays visible, so a fast send is still seen. */
export const FLUSH_MIN_VISIBLE_MS = 600

/** DB limit for a finding title: 1 to 200 characters. */
export const FINDING_TITLE_MAX = 200

/** My Work "This week" means the NEXT 7 DAYS after today (not the calendar week, not Monday to Sunday). Today has its own group. */
export const MY_WORK_SOON_DAYS = 7

/** My Work: group by due date only when schedule occurrences exist on the server (069 is not applied). Until then: Returned, In progress, Submitted. */
export const MY_WORK_DUE_GROUPS = false

/** Due dates are days in the time zone SAVED ON THE ASSIGNMENT (schedule), with its saved due date; there is no company-level zone.
 *  A record without `dueTimezone` is read in UTC and shown with a visible "UTC" label. Real build: always the assignment's own zone, never this. */
export const ASSIGNMENT_TIMEZONE_FALLBACK = "UTC"
/** Zone label shown beside a due date: the stored zone, or "UTC" when none is stored (never a guessed country). */
export const dueZoneLabel = (tz?: string): string => tz ?? ASSIGNMENT_TIMEZONE_FALLBACK
/** Local calendar day (YYYY-MM-DD) of a moment in a zone. A date-only string ("2026-11-28") is already a day and is returned as is. DST safe: the zone decides the day, never a fixed offset. */
export function localDay(value: string | number | Date, tz: string = ASSIGNMENT_TIMEZONE_FALLBACK): string {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(value))
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ""
  return `${get("year")}-${get("month")}-${get("day")}`
}
/** Statuses the server has NOT received (or not accepted). Only these can be overdue. A queued, unsent entry leaves the record in one of them. */
export const NOT_RECEIVED_STATUSES = ["scheduled", "draft", "in_progress", "returned"] as const

/** Review Overdue needs a due date PER REVIEW STAGE. None exists in the schema or the mock (do not use the inspection due date instead; the team defines the review due date or SLA first). Stays false until then, so nothing is red for review. */
export const REVIEW_STAGE_DUE_DATE_EXISTS = false
