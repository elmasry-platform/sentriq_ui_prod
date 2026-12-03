// Template lifecycle, UI preview only. The server decides (api.form_* RPCs). Error names match the server's names
// so the UI can map them to one localized message each. Brief v3.5 C1-1, C1-2, C1-4, C1-5, C1-10, C3-2.
import { charCount } from "../inspections/policy.ts"

export type LifecycleState = "draft" | "in_approval" | "published" | "retired"
export type LifecycleEventType = "created" | "edited" | "submitted" | "withdrawn" | "returned" | "approved" | "published" | "retired" | "unretired" | "cloned" | "preview_opened"
export type LifecycleEvent = { id: string; at: string; actorId: string; type: LifecycleEventType; from: LifecycleState; to: LifecycleState; reason?: string; changeNote?: string }
export type FormLifecycle = {
  formId: string
  state: LifecycleState
  version: number            // next/current version number; edit on a published form starts version + 1
  createdBy: string
  lastEditedBy: string
  submittedBy?: string
  changeNote?: string
  hasPublished: boolean      // a version was published before (a change note is then required)
  history: LifecycleEvent[]  // append-only
}
export type LifecycleErrorCode =
  | "form_locked_in_approval" | "form_status_transition_not_allowed" | "form_return_reason_required" | "form_change_note_required"
  | "form_reason_required" | "form_approver_must_differ_from_author" | "form_no_independent_reviewer" | "form_publish_requires_approval" | "form_validation_failed" | "form_retired" | "no_permission" | "form_unretire_not_permitted" | "form_unretire_version_mismatch"
export class LifecycleError extends Error {
  readonly code: LifecycleErrorCode
  constructor(code: LifecycleErrorCode) { super(code); this.code = code }
}

export const MIN_LIFECYCLE_REASON = 5
export const MIN_CHANGE_NOTE = 5
export type Actor = { id: string; canApprove?: boolean; canRetire?: boolean; canClone?: boolean }
/** independentReviewers: how many authorized reviewers exist who did not create, edit or send this template. 0 means nobody can publish it until the company assigns one. There is no single-approver mode. */
export type ApprovalContext = { independentReviewers: number }

const ev = (rec: FormLifecycle, actor: Actor, type: LifecycleEventType, to: LifecycleState, extra: Partial<LifecycleEvent> = {}): FormLifecycle => ({
  ...rec, state: to, history: [...rec.history, { id: `ev_${rec.history.length + 1}`, at: new Date().toISOString(), actorId: actor.id, type, from: rec.state, to, ...extra }],
})

export function newLifecycle(formId: string, creatorId: string): FormLifecycle {
  return { formId, state: "draft", version: 1, createdBy: creatorId, lastEditedBy: creatorId, hasPublished: false, history: [{ id: "ev_1", at: new Date().toISOString(), actorId: creatorId, type: "created", from: "draft", to: "draft" }] }
}

/** The lifecycle the screen starts in, from what the saved template says. Published stays published (locked, an edit starts the next version);
 *  a draft that already has a published version is the NEXT version (hasPublished, so a change note is needed); Archived is retired. Mock only. */
export function lifecycleFromForm(form: { id: string; status: "Draft" | "Published" | "Archived"; publishedVersions: { version: number }[] }, userId: string): FormLifecycle {
  const last = Math.max(0, ...form.publishedVersions.map((v) => v.version)), base = newLifecycle(form.id, userId)
  if (form.status === "Published") return { ...base, state: "published", version: Math.max(1, last), hasPublished: true }
  if (form.status === "Archived") return { ...base, state: "retired", version: Math.max(1, last), hasPublished: last > 0 }
  return last > 0 ? { ...base, version: last + 1, hasPublished: true } : base
}

/** Editing: refused in approval and when retired. A published template is a fixed snapshot: an edit opens a NEW draft at the next version. */
export function recordEdit(rec: FormLifecycle, actor: Actor): FormLifecycle {
  if (rec.state === "in_approval") throw new LifecycleError("form_locked_in_approval")
  if (rec.state === "retired") throw new LifecycleError("form_retired")
  if (rec.state === "published") return { ...ev(rec, actor, "edited", "draft"), version: rec.version + 1, hasPublished: true, lastEditedBy: actor.id, changeNote: undefined, submittedBy: undefined }
  return { ...rec, lastEditedBy: actor.id }
}

export function submitForApproval(rec: FormLifecycle, actor: Actor, changeNote: string | undefined, validationErrorCount: number, ctx: ApprovalContext): FormLifecycle {
  if (rec.state === "in_approval") throw new LifecycleError("form_locked_in_approval")
  if (rec.state !== "draft") throw new LifecycleError("form_status_transition_not_allowed")
  /** No single-approver mode: with no independent reviewer the send itself is refused, so the template stays a draft and editable. */
  if (ctx.independentReviewers < 1) throw new LifecycleError("form_no_independent_reviewer")
  if (validationErrorCount > 0) throw new LifecycleError("form_validation_failed")
  if (charCount(changeNote) < MIN_CHANGE_NOTE) throw new LifecycleError("form_change_note_required")
  return { ...ev(rec, actor, "submitted", "in_approval", { changeNote: changeNote?.trim() }), submittedBy: actor.id, changeNote: changeNote?.trim() }
}

/** The author's only action while the template is in approval. Needs a reason. A different event type from a return. */
export function withdraw(rec: FormLifecycle, actor: Actor, reason: string): FormLifecycle {
  if (rec.state !== "in_approval") throw new LifecycleError("form_status_transition_not_allowed")
  if (charCount(reason) < MIN_LIFECYCLE_REASON) throw new LifecycleError("form_return_reason_required")
  return ev(rec, actor, "withdrawn", "draft", { reason: reason.trim() })
}

export function returnToDraft(rec: FormLifecycle, approver: Actor, reason: string): FormLifecycle {
  if (rec.state !== "in_approval") throw new LifecycleError("form_status_transition_not_allowed")
  if (!approver.canApprove) throw new LifecycleError("no_permission")
  if (charCount(reason) < MIN_LIFECYCLE_REASON) throw new LifecycleError("form_return_reason_required")
  return ev(rec, approver, "returned", "draft", { reason: reason.trim() })
}

/** Creator, last editor and submitter of a TEMPLATE cannot approve it (not for inspections). No exception. */
export function mustDifferFromAuthor(rec: FormLifecycle, actorId: string) { return [rec.createdBy, rec.lastEditedBy, rec.submittedBy].includes(actorId) }
export function approvalBlock(rec: FormLifecycle, actor: Actor, ctx: ApprovalContext): LifecycleErrorCode | undefined {
  if (rec.state !== "in_approval") return rec.state === "draft" ? "form_publish_requires_approval" : "form_status_transition_not_allowed"
  if (!actor.canApprove) return "no_permission"
  if (mustDifferFromAuthor(rec, actor.id)) return "form_approver_must_differ_from_author"
  if (ctx.independentReviewers < 1) return "form_no_independent_reviewer"
  return undefined
}
export function approveAndPublish(rec: FormLifecycle, actor: Actor, ctx: ApprovalContext): FormLifecycle {
  const block = approvalBlock(rec, actor, ctx); if (block) throw new LifecycleError(block)
  const approved = ev(rec, actor, "approved", "published", { changeNote: rec.changeNote })
  return { ...approved, hasPublished: true, history: [...approved.history, { ...approved.history[approved.history.length - 1], id: `ev_${approved.history.length + 1}`, type: "published", from: "in_approval", to: "published" }] }
}

/** Any move into retired needs a reason of at least 5 characters (DB rule, code form_reason_required). */
export function retire(rec: FormLifecycle, actor: Actor, reason: string): FormLifecycle {
  if (!actor.canRetire) throw new LifecycleError("no_permission")
  if (rec.state !== "published") throw new LifecycleError("form_status_transition_not_allowed")
  if (charCount(reason) < MIN_LIFECYCLE_REASON) throw new LifecycleError("form_reason_required")
  return ev(rec, actor, "retired", "retired", { reason: reason.trim() })
}

/** Where an un-retired template goes: back to Published, the SAME previously published version, logged in History.
 *  NOTE: the Backend API and DB 058/060 said draft. Until Backend changes, this UI preview and the server disagree. */
export const UNRETIRE_TARGET: "draft" | "published" = "published"
/** Un-retire: back to UNRETIRE_TARGET. Same version number (nothing new is created). Logged in History. No new reason needed; one may be given. */
export function unretire(rec: FormLifecycle, actor: Actor, reason?: string): FormLifecycle {
  if (!actor.canRetire) throw new LifecycleError("form_unretire_not_permitted") // server: 403
  if (rec.state !== "retired") throw new LifecycleError("form_status_transition_not_allowed")
  if (!rec.hasPublished) throw new LifecycleError("form_unretire_version_mismatch") // server: 409. Mock rule: there must be a previously published version to go back to.
  return ev(rec, actor, "unretired", UNRETIRE_TARGET, reason?.trim() ? { reason: reason.trim() } : {})
}

/** Opening the preview is logged as evidence and never blocks approval (decision 3). */
export function logPreviewOpened(rec: FormLifecycle, actor: Actor): FormLifecycle {
  if (rec.state !== "in_approval") return rec
  return { ...rec, history: [...rec.history, { id: `ev_${rec.history.length + 1}`, at: new Date().toISOString(), actorId: actor.id, type: "preview_opened", from: rec.state, to: rec.state }] }
}

/** What the screen may show for this person right now. Hiding is a courtesy: the server enforces. */
export function availableActions(rec: FormLifecycle, actor: Actor, ctx: ApprovalContext) {
  const author = mustDifferFromAuthor(rec, actor.id)
  return {
    edit: rec.state === "draft" || rec.state === "published",
    submit: rec.state === "draft",
    withdraw: rec.state === "in_approval" && (rec.submittedBy === actor.id || rec.createdBy === actor.id),
    approve: rec.state === "in_approval" && !approvalBlock(rec, actor, ctx),
    return: rec.state === "in_approval" && !!actor.canApprove && !author,
    retire: rec.state === "published" && !!actor.canRetire,
    unretire: rec.state === "retired" && !!actor.canRetire,
    clone: !!actor.canClone && rec.state !== "draft",
    approveBlockedBecauseAuthor: rec.state === "in_approval" && !!actor.canApprove && author,
    noIndependentReviewer: (rec.state === "in_approval" || rec.state === "draft") && ctx.independentReviewers < 1,
    submitBlocked: rec.state === "draft" && ctx.independentReviewers < 1,
  }
}

/** The reviewer's return, shown to the author until the next send. Draft only; the newest of "returned" and "submitted" decides. */
export function returnInfo(rec: FormLifecycle): { reason: string; actorId: string; at: string } | undefined {
  if (rec.state !== "draft") return undefined
  const last = [...rec.history].reverse().find((e) => e.type === "returned" || e.type === "submitted")
  return last && last.type === "returned" ? { reason: last.reason ?? "", actorId: last.actorId, at: last.at } : undefined
}

/** Server answer to un-retire: 403 form_unretire_not_permitted, 409 form_unretire_version_mismatch. Anything else: null (the caller keeps its generic text). */
export function unretireCodeFromHttp(status: number, body?: { code?: string; reason?: string }): LifecycleErrorCode | null {
  const name = body?.code ?? body?.reason
  if (name === "form_unretire_not_permitted" || (status === 403 && !name)) return "form_unretire_not_permitted"
  if (name === "form_unretire_version_mismatch" || (status === 409 && !name)) return "form_unretire_version_mismatch"
  return null
}
