/**
 * A suspended company: the one decision every workspace screen defers to.
 *
 * His 20 Dec decision (b): authentication may succeed, tenant workspace access is denied, the suspended state is
 * shown clearly, platform owners and subowners still manage the company through the control plane, and re-enabling is
 * an explicit auditable action. The backend answers `company_suspended` on any company-scoped call, and the company
 * row itself stays readable by its own members (migration 202612200021) precisely so a screen can name the company
 * and say why it is closed rather than showing a page of empty lists.
 *
 * This is the screen and the error. It is not the denial: the denial is the database's, in the permission helpers
 * every company-scoped read and write already goes through, and it holds whether or not this screen ever renders.
 *
 * Two states, two sentences. `suspended` is the one a platform operator can undo, and the copy says so. `closed` is
 * not the same thing, and telling a closed company's member that someone "has to re-enable it" would be a promise
 * nobody made.
 */
export const SUSPENDED_NOTICE = {
  title: "This company is suspended",
  reason: "A platform operator has to re-enable it before anyone can work in it.",
} as const

export const CLOSED_NOTICE = {
  title: "This company is closed",
  reason: "The company has been closed. Contact the platform operator if this is a mistake.",
} as const

/** The same four lines in Arabic, the wording the API's own envelopes carry. */
export const SUSPENDED_NOTICE_AR = {
  title: "هذه الشركة موقوفة",
  reason: "يجب أن يعيد مشغّل المنصة تفعيلها قبل أن يعمل فيها أحد.",
} as const

export const CLOSED_NOTICE_AR = {
  title: "هذه الشركة مغلقة",
  reason: "تم إغلاق هذه الشركة. تواصل مع مشغّل المنصة إذا كان هذا خطأً.",
} as const

export interface TenantLike {
  status?: string | null
  name?: string | null
  code?: string | null
}

/** True only when the server said the company is not active. A missing status is not a suspension. */
export function isCompanySuspended(tenant: TenantLike | null | undefined): boolean {
  return typeof tenant?.status === "string" && tenant.status !== "active"
}

/** The notice to render for this company, or null when the company is active. */
export function suspendedNoticeFor(
  tenant: TenantLike | null | undefined,
  lang: "en" | "ar",
): { title: string; reason: string } | null {
  if (!isCompanySuspended(tenant)) return null
  const closed = tenant?.status === "closed"
  if (lang === "ar") return { ...(closed ? CLOSED_NOTICE_AR : SUSPENDED_NOTICE_AR) }
  return { ...(closed ? CLOSED_NOTICE : SUSPENDED_NOTICE) }
}

/** True when a call was refused because the company is suspended, whatever else the error says. */
export function isSuspendedRefusal(code: string | null | undefined): boolean {
  return code === "company_suspended"
}

/** Where a blocked person can go instead: the control plane for an operator, sign-in for a member. */
export function suspendedWayOut(
  entry: { platform?: boolean } | null | undefined,
  lang: "en" | "ar" = "en",
): { href: string; label: string } {
  const platform = Boolean(entry?.platform)
  if (lang === "ar") {
    return platform
      ? { href: "/platform/overview", label: "فتح مساحة عمل المنصة" }
      : { href: "/signin", label: "العودة إلى تسجيل الدخول" }
  }
  return platform
    ? { href: "/platform/overview", label: "Open Platform Workspace" }
    : { href: "/signin", label: "Back to sign in" }
}
