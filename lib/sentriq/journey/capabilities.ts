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

/** Convenience for `disabled` attributes and conditional rendering. */
export function allows(envelope: CapabilityEnvelope | null | undefined, key: string | null | undefined): boolean {
  return can(envelope, key).allowed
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
 * The capability keys this journey's controls need, as agreed with the backend.
 *
 * Left `null` on purpose. CONTRACT.md §0.1 lists the prototype's flat names
 * (`publish_forms`, `manage_inspections`, …) and the platform owner has since
 * ruled that the product's real keys are dotted and owned by the backend
 * catalog. Until sentriq_backend publishes the dotted keys, each entry stays
 * null and every control it gates fails closed rather than guessing a name.
 * Filling one in is a one-line change here, and only against a key the backend
 * actually returns.
 */
export const CAPABILITY = {
  accessPlatformWorkspace: null,
  managePlatformOperators: null,
  managePlatformTenants: null,
  managePlatformInvitations: null,
  accessCompanyWorkspace: null,
  manageStructure: null,
  manageUserLifecycle: null,
  manageCompanyAccess: null,
  viewCompanyEntitlements: null,
  publishForms: null,
  manageForms: null,
  startInspection: null,
  createCorrectiveAction: null,
  advanceAssignedAction: null,
  verifyActionClosure: null,
  verifyCriticalClosure: null,
  exportReports: null,
  viewHseOverview: null,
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
