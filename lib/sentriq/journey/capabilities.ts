/**
 * Capability gating for the new journey.
 *
 * Two rules, both from the platform owner:
 *
 * 1. Permission keys in this product are dotted (`hse.reports.read` style) and
 *    are owned by the backend's permission catalog. The client never invents
 *    one: a key it has not been given is a key it cannot check.
 * 2. Anything in the capability matrix fails closed. A missing key, an unknown
 *    key, an `expired` envelope row or a malformed response all deny.
 *
 * So every gated control asks this module, and this module only allows a key it
 * was actually given by the server. There is no default-allow path.
 */

export type EffectiveDecision = "allowed" | "denied" | "expired"

/** One row of `GET /v1/me/capabilities` (CONTRACT §2). */
export interface CapabilityRow {
  capabilityKey: string
  effective: EffectiveDecision
  reasonKey: string
  scopeType?: string
  scopeDetail?: string
  scopeDetailAr?: string
  explicitDenyReason?: string
  explicitDenyReasonAr?: string
}

export interface CapabilityEnvelope {
  items: CapabilityRow[]
  delegatedSiteIds?: string[]
}

export interface CapabilityDecision {
  allowed: boolean
  /** `reasonKey` from the envelope when denied, else null. Drives the inline reason the UI prints. */
  reasonKey: string | null
  /** The human reason the server sent for an explicit deny, when it sent one. */
  explicitDenyReason: string | null
  explicitDenyReasonAr: string | null
}

const DENIED: CapabilityDecision = {
  allowed: false,
  reasonKey: null,
  explicitDenyReason: null,
  explicitDenyReasonAr: null,
}

/**
 * Does the acting person hold this capability?
 *
 * `key` is the dotted key exactly as the backend publishes it. A null/empty key
 * means the mapping has not been agreed with the backend yet, and the answer is
 * no: an unchecked control is never shown as enabled.
 */
export function can(envelope: CapabilityEnvelope | null | undefined, key: string | null | undefined): CapabilityDecision {
  if (!key) return DENIED
  if (!envelope || !Array.isArray(envelope.items)) return DENIED
  const row = envelope.items.find((item) => item?.capabilityKey === key)
  if (!row) return DENIED
  if (row.effective !== "allowed") {
    return {
      allowed: false,
      reasonKey: row.reasonKey ?? null,
      explicitDenyReason: row.explicitDenyReason ?? null,
      explicitDenyReasonAr: row.explicitDenyReasonAr ?? null,
    }
  }
  return { allowed: true, reasonKey: row.reasonKey ?? null, explicitDenyReason: null, explicitDenyReasonAr: null }
}

/**
 * Reasons that mean "you may look, not touch".
 *
 * `platform_owner_read` is the database's answer for an entered platform owner: the key is allowed so the company
 * shell paints, and the reason says that entry is read-only. `can()` answers whether the person may see the surface
 * at all, which is what the workspace gate asks, and the owner must pass it. Anything that would change data asks
 * `mayWrite()` instead, which reads that same row as a no - so the screen never offers an action the server refuses.
 */
export const READ_ONLY_REASON = "platform_owner_read"

export function isReadOnlyReason(reasonKey: string | null | undefined): boolean {
  return reasonKey === READ_ONLY_REASON
}

/** May the person act with this capability? Being allowed to see a surface is not being allowed to change it. */
export function mayWrite(envelope: CapabilityEnvelope | null | undefined, key: string | null | undefined): CapabilityDecision {
  const decision = can(envelope, key)
  if (!decision.allowed) return decision
  if (!isReadOnlyReason(decision.reasonKey)) return decision
  return {
    allowed: false,
    reasonKey: decision.reasonKey,
    explicitDenyReason: null,
    explicitDenyReasonAr: null,
  }
}

/** Convenience for `disabled` attributes and conditional rendering. */
export function allows(envelope: CapabilityEnvelope | null | undefined, key: string | null | undefined): boolean {
  return can(envelope, key).allowed
}

/**
 * May the person use this capability for the chosen site? A `site` row names the sites it reaches, so one site never
 * stands for all of them. No chosen site is allowed: the server narrows that answer to the authorized sites.
 */
export function allowsForSite(
  envelope: CapabilityEnvelope | null | undefined,
  key: string | null | undefined,
  siteId: string | null | undefined,
): boolean {
  if (!allows(envelope, key)) return false
  const row = envelope?.items.find((item) => item?.capabilityKey === key)
  if (row?.scopeType !== "site" || !siteId) return true
  return (row.scopeDetail ?? "").split(",").includes(siteId)
}

/**
 * May the acting person act on this site? A delegated company admin is limited
 * to the sites in their envelope; a person with no delegation list is not
 * limited by this function (their company membership is the limit, enforced
 * server-side).
 */
export function siteInDelegation(envelope: CapabilityEnvelope | null | undefined, siteId: string | null | undefined): boolean {
  const delegated = envelope?.delegatedSiteIds
  if (!delegated || delegated.length === 0) return true
  if (!siteId) return false
  return delegated.includes(siteId)
}

/**
 * The capability keys this journey's controls need.
 *
 * CONTRACT.md §0.1 spells these flat (`publish_forms`, `manage_inspections`, …),
 * which is not how this product keys permissions. The dotted names below are the
 * ones the database published as authoritative for `iam.permission_catalog`;
 * they are the only names the UI checks. `can()` still denies anything the
 * envelope does not carry, so a key the backend has not shipped yet fails
 * closed rather than opening a control.
 *
 * Two things stay out of this table on purpose. The two structural rules (an
 * assignee can never close their own action, only the Platform Owner manages
 * subowners) are database rules, not capabilities, so no key grants them. And
 * the company admin's refusal on critical/high closure is a task-scope deny
 * row in `iam.company_access_rules`, which arrives through the envelope as a
 * denied `hse.actions.close_review.critical` rather than a role check here.
 */
export const CAPABILITY = {
  accessPlatformWorkspace: "platform.workspace.access",
  managePlatformOperators: "platform.operators.manage",
  managePlatformTenants: "platform.tenants.manage",
  managePlatformInvitations: "platform.invitations.manage",
  accessCompanyWorkspace: "core.workspace.access",
  manageStructure: "core.structure.manage",
  manageUserLifecycle: "iam.members.lifecycle",
  manageCompanyAccess: "iam.access_rules.manage",
  viewCompanyEntitlements: "core.entitlements.read",
  publishForms: "hse.forms.approve",
  manageForms: "hse.forms.manage",
  startInspection: "hse.inspections.create",
  createCorrectiveAction: "hse.actions.manage",
  advanceAssignedAction: "hse.actions.update_assigned",
  verifyActionClosure: "hse.actions.close_review",
  verifyCriticalClosure: "hse.actions.close_review.critical",
  // HSE reports. `export` is the People-records export and is a different permission.
  exportReports: "hse.reports.read",
  viewHseOverview: "hse.dashboard.read",
} as const satisfies Record<string, string | null>

export type CapabilityName = keyof typeof CAPABILITY

/** Resolve a journey capability to its dotted key, or null when it is not yet agreed. */
export function capabilityKey(name: CapabilityName): string | null {
  return CAPABILITY[name]
}

/** Gate on a journey capability by name. Fails closed while its key is null. */
export function canByName(
  envelope: CapabilityEnvelope | null | undefined,
  name: CapabilityName,
): CapabilityDecision {
  return can(envelope, capabilityKey(name))
}
