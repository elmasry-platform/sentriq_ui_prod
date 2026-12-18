const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const
const MONTHS_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"] as const

/**
 * Formats ISO timestamps (`2026-12-12T09:14:00Z`) into clean Swiss instrument
 * typography (`Dec 12, 2026 · 09:14`) and date-only strings (`2026-12-12`)
 * into `Dec 12, 2026`.
 */
export function formatEliteTimestamp(value: string | null | undefined, lang: "en" | "ar" = "en"): string {
  if (!value) return "—"
  const trimmed = value.trim()
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:Z|[+-]\d{2}:?\d{2})?)?$/.exec(trimmed)
  if (!isoMatch) return trimmed

  const year = Number(isoMatch[1])
  const monthIdx = Number(isoMatch[2]) - 1
  const day = Number(isoMatch[3])
  const hh = isoMatch[4]
  const mm = isoMatch[5]

  if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) return trimmed

  const datePart =
    lang === "ar"
      ? `${day} ${MONTHS_AR[monthIdx]} ${year}`
      : `${MONTHS_EN[monthIdx]} ${day}, ${year}`

  if (hh !== undefined && mm !== undefined) {
    return `${datePart} · ${hh}:${mm}`
  }
  return datePart
}

const ENUM_LABELS: Record<string, { en: string; ar: string }> = {
  open: { en: "Open", ar: "مفتوح" },
  under_review: { en: "Under Review", ar: "قيد المراجعة" },
  in_review: { en: "Under Review", ar: "قيد المراجعة" },
  in_progress: { en: "In Progress", ar: "قيد التنفيذ" },
  closure_requested: { en: "Closure Requested", ar: "طلب إغلاق" },
  verified_closed: { en: "Verified Closed", ar: "مغلق ومعتمد" },
  closed: { en: "Closed", ar: "مغلق" },
  resolved: { en: "Resolved", ar: "تم الحل" },
  action_created: { en: "Action Created", ar: "تم إنشاء إجراء" },
  action_needed: { en: "Action Required", ar: "يتطلب إجراء" },
  complete: { en: "Verified", ar: "مُعتمد" },
  completed: { en: "Completed", ar: "مكتمل" },
  draft: { en: "Draft", ar: "مسودة" },
  published: { en: "Published", ar: "منشور" },
  archived: { en: "Archived", ar: "مؤرشف" },
  submitted: { en: "Submitted", ar: "مرسل" },
  approved: { en: "Approved", ar: "معتمد" },
  returned: { en: "Returned", ar: "مُعاد" },
  queued: { en: "Queued", ar: "مجدول" },
  pending: { en: "Pending", ar: "معلّق" },
  accepted: { en: "Accepted", ar: "مقبول" },
  revoked: { en: "Revoked", ar: "ملغى" },
  expired: { en: "Expired", ar: "منتهي" },
  active: { en: "Active", ar: "نشط" },
  suspended: { en: "Suspended", ar: "موقوف" },
  deactivated: { en: "Deactivated", ar: "معطّل" },
  yes_no: { en: "Yes / No", ar: "نعم / لا" },
  short_text: { en: "Short Text", ar: "نص قصير" },
  long_text: { en: "Long Text", ar: "نص طويل" },
  integer: { en: "Whole Number", ar: "رقم صحيح" },
  decimal: { en: "Decimal", ar: "رقم عشري" },
  time: { en: "Time", ar: "وقت" },
  datetime: { en: "Date & Time", ar: "تاريخ ووقت" },
  single_select: { en: "Single Choice", ar: "اختيار فردي" },
  multi_select: { en: "Multiple Choice", ar: "اختيار متعدد" },
  file: { en: "File Attachment", ar: "مرفق ملف" },
  attestation: { en: "Attestation", ar: "إقرار" },
  signature: { en: "Signature", ar: "توقيع" },
  instruction: { en: "Instruction", ar: "تعليمات" },
  gps: { en: "GPS Location", ar: "موقع GPS" },
  calculated: { en: "Calculated", ar: "محسوب" },
  single_choice: { en: "Single Choice", ar: "اختيار فردي" },
  multi_choice: { en: "Multiple Choice", ar: "اختيار متعدد" },
  repeating_group: { en: "Repeating Group", ar: "مجموعة متكررة" },
  photo: { en: "Photo Capture", ar: "التقاط صورة" },
  text: { en: "Text", ar: "نص" },
  number: { en: "Numeric", ar: "رقم" },
  date: { en: "Date", ar: "تاريخ" },
  critical: { en: "Critical", ar: "حرج" },
  high: { en: "High", ar: "عالٍ" },
  medium: { en: "Medium", ar: "متوسط" },
  low: { en: "Low", ar: "منخفض" },
  company_admin: { en: "Company Admin", ar: "مدير الشركة" },
  hse_reviewer: { en: "HSE Reviewer", ar: "مراجع HSE" },
  supervisor: { en: "Supervisor", ar: "مشرف" },
  inspector: { en: "Inspector", ar: "مفتش" },
  worker: { en: "Field Worker", ar: "عامل ميداني" },
}

export function formatEnumLabel(raw: string | null | undefined, lang: "en" | "ar" = "en"): string {
  if (!raw) return "—"
  const normalized = raw.trim().toLowerCase()
  const known = ENUM_LABELS[normalized]
  if (known) return lang === "ar" ? known.ar : known.en
  return raw
    .trim()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (char) => char.toUpperCase())
}

export interface SlaChronographState {
  days: number
  hours: number
  minutes: number
  overdue: boolean
  progressPct: number
  filledTicks: number
  severity: "critical" | "warning" | "healthy"
}

export function computeSlaChronograph(
  dueDateIso: string | null | undefined,
  referenceIso: string | null | undefined,
  windowDays: number = 14
): SlaChronographState {
  if (!dueDateIso || !referenceIso) {
    return { days: 0, hours: 0, minutes: 0, overdue: false, progressPct: 0, filledTicks: 0, severity: "healthy" }
  }
  const parseUtc = (iso: string, endOfDay: boolean): number => {
    const trimmed = iso.trim()
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return Date.parse(`${trimmed}T${endOfDay ? "23:59:00" : "09:41:00"}Z`)
    }
    const parsed = Date.parse(trimmed)
    return Number.isNaN(parsed) ? 0 : parsed
  }

  const refMs = parseUtc(referenceIso, false)
  const dueMs = parseUtc(dueDateIso, true)
  const diffMs = dueMs - refMs
  const overdue = diffMs < 0
  const absMinutes = Math.max(0, Math.floor(Math.abs(diffMs) / 60_000))
  const days = Math.floor(absMinutes / (60 * 24))
  const hours = Math.floor((absMinutes % (60 * 24)) / 60)
  const minutes = absMinutes % 60

  const windowMs = Math.max(1, windowDays) * 86_400_000
  const progressPct = overdue
    ? 100
    : Math.max(8, Math.min(98, Math.round(((windowMs - Math.min(windowMs, diffMs)) / windowMs) * 100)))

  const filledTicks = Math.round((progressPct / 100) * 60)
  const severity: SlaChronographState["severity"] =
    overdue || days === 0 ? "critical" : days <= 3 ? "warning" : "healthy"

  return { days, hours, minutes, overdue, progressPct, filledTicks, severity }
}

export function computeRunwayChronometer(
  remainingDays: number | null | undefined,
  totalDays: number = 365,
  isProvisioning: boolean = false
): { pct: number; clampedDays: number; tone: "healthy" | "warning" | "provisioning" } {
  if (isProvisioning || remainingDays === null || remainingDays === undefined) {
    return { pct: 0, clampedDays: 0, tone: "provisioning" }
  }
  const safeTotal = Math.max(1, totalDays)
  const clampedDays = Math.max(0, Math.min(safeTotal, Math.round(remainingDays)))
  const pct = Math.round((clampedDays / safeTotal) * 100)
  const tone = clampedDays <= 60 ? "warning" : "healthy"
  return { pct, clampedDays, tone }
}

export function computeComplianceArc(
  percentage: number,
  targetPct: number = 90
): { clampedPct: number; targetPct: number; deltaFromTarget: number; arcRatio: number } {
  const clampedPct = Math.max(0, Math.min(100, Math.round(percentage)))
  const clampedTarget = Math.max(0, Math.min(100, Math.round(targetPct)))
  return {
    clampedPct,
    targetPct: clampedTarget,
    deltaFromTarget: clampedPct - clampedTarget,
    arcRatio: clampedPct / 100,
  }
}

