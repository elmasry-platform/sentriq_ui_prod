/**
 * Record statuses as the platform actually stores them.
 *
 * The new journey's screens were designed against the prototype's vocabulary
 * (SPEC §7): findings open → under_review → closed, inspections queued →
 * in_progress → completed, actions open → in_progress → closure_requested →
 * closed. The database predates that vocabulary and existing rows still carry
 * the older words (findings `action_created` / `resolved`, inspections `draft` /
 * `submitted` / `in_review` / `returned` / `approved`). Both sets must render:
 * a register that shows a blank cell or a raw enum for a legacy row is a bug.
 *
 * Arabic here is copied from the prototype's badge table
 * (src/components/ui/Badges.tsx), which is the rendering the owner approved.
 * Those strings are object literals, so COPY.md's mechanical extraction from
 * `t('en', 'ar')` calls does not contain them; see the note in
 * docs/spec/DECISIONS.md.
 */

export type StatusTone = "success" | "info" | "review" | "warning" | "critical" | "neutral"

export interface StatusLabel {
  en: string
  ar: string
  tone: StatusTone
}

/** Every status any screen may receive, new vocabulary and legacy vocabulary. */
export const STATUS_LABELS: Readonly<Record<string, StatusLabel>> = {
  // Shared
  active: { en: "Active", ar: "نشط", tone: "success" },
  suspended: { en: "Suspended", ar: "موقوف", tone: "critical" },
  deactivated: { en: "Deactivated", ar: "معطّل", tone: "neutral" },
  enabled: { en: "Enabled", ar: "مُفعّل", tone: "success" },
  disabled: { en: "Disabled", ar: "معطّل", tone: "neutral" },
  planned: { en: "Planned", ar: "مخطط", tone: "neutral" },
  pending: { en: "Pending", ar: "معلّق", tone: "warning" },
  accepted: { en: "Accepted", ar: "مقبول", tone: "success" },
  expired: { en: "Expired", ar: "منتهي الصلاحية", tone: "critical" },
  revoked: { en: "Revoked", ar: "ملغاة", tone: "neutral" },
  complete: { en: "Complete", ar: "مكتمل", tone: "success" },
  action_needed: { en: "Action needed", ar: "يتطلب إجراء", tone: "critical" },
  overdue: { en: "Overdue", ar: "متأخر", tone: "critical" },
  commissioning: { en: "Commissioning", ar: "قيد التهيئة", tone: "info" },

  // Company forms
  draft: { en: "Draft", ar: "مسودة", tone: "warning" },
  in_review: { en: "In review", ar: "قيد المراجعة", tone: "review" },
  published: { en: "Published", ar: "منشور", tone: "success" },
  archived: { en: "Archived", ar: "مؤرشف", tone: "neutral" },

  // Inspections — current vocabulary
  queued: { en: "Queued", ar: "مجدول", tone: "neutral" },
  in_progress: { en: "In progress", ar: "قيد التنفيذ", tone: "info" },
  completed: { en: "Completed", ar: "مكتمل", tone: "success" },
  // Inspections — legacy vocabulary, tolerated but unexpected: the API now
  // serialises submitted and approved as completed, and a row written by an older
  // deployment can still carry the old value. Kept so such a row labels correctly
  // instead of blanking a cell.
  submitted: { en: "Submitted", ar: "مُقدّم", tone: "success" },
  returned: { en: "Returned", ar: "مُعاد", tone: "warning" },
  approved: { en: "Approved", ar: "معتمد", tone: "success" },

  // Findings — current vocabulary
  open: { en: "Open", ar: "مفتوح", tone: "warning" },
  under_review: { en: "Under review", ar: "قيد المراجعة", tone: "review" },
  closed: { en: "Closed", ar: "مُغلق", tone: "success" },
  // Findings — legacy vocabulary, tolerated but unexpected, for rows written
  // before the journey vocabulary existed.
  action_created: { en: "Action created", ar: "تم إنشاء إجراء", tone: "warning" },
  resolved: { en: "Resolved", ar: "تم الحل", tone: "success" },

  // Corrective actions
  closure_requested: { en: "Closure requested", ar: "طلب إغلاق", tone: "review" },
}

/** A label for any stored status, or null when the code is unknown (render the raw code, never a guess). */
export function statusLabel(status: string | null | undefined): StatusLabel | null {
  if (!status) return null
  return STATUS_LABELS[status] ?? null
}

export type RegisterTab = "open" | "under_review" | "closed"

/**
 * Which findings-register tab a stored status belongs to. A legacy
 * `action_created` finding is still an open finding: creating a corrective
 * action does not change finding status (CONTRACT DECISION-5), so it belongs in
 * Open. A legacy `resolved` finding is closed in substance.
 */
export function findingBucket(status: string): RegisterTab {
  if (status === "closed" || status === "resolved") return "closed"
  if (status === "under_review" || status === "in_review") return "under_review"
  return "open"
}

export type InspectionBucket = "queued" | "in_progress" | "completed"

/**
 * Which inspections-register tab a stored status belongs to. Legacy
 * `draft` inspections never started, so they sit with queued; `submitted` and
 * `approved` are finished records; `in_review` and `returned` are back in the
 * field, so they sit with in progress.
 */
export function inspectionBucket(status: string): InspectionBucket {
  switch (status) {
    case "completed":
    case "submitted":
    case "approved":
      return "completed"
    case "in_progress":
    case "in_review":
    case "returned":
      return "in_progress"
    default:
      return "queued"
  }
}

/** The four-step lifecycle strip on a corrective action case file. */
export const ACTION_LIFECYCLE = ["open", "in_progress", "closure_requested", "closed"] as const
export type ActionLifecycleStep = (typeof ACTION_LIFECYCLE)[number]

/** 0-based position of the current step, or -1 when the stored status is not on the strip. */
export function actionLifecycleIndex(status: string): number {
  return ACTION_LIFECYCLE.indexOf(status as ActionLifecycleStep)
}
