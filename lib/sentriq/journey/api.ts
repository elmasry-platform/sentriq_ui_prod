/**
 * The journey's backend surface (CONTRACT.md).
 *
 * One request helper for the whole journey, because four conventions apply to
 * every call and forgetting one is a silent bug:
 *
 * - the tenant travels in `X-Tenant-Id` and, on the four routes listed in
 *   `TENANT_QUERY_ROUTES`, also as a `tenantId` query parameter; never in the path;
 * - every list is a page `{items, nextCursor}` and the cursor goes back verbatim;
 * - errors are `{code, error:{code, message, messageAr, details, requestId}}`, and
 *   behaviour keys on `error.code`, never on message text;
 * - creating calls carry an `Idempotency-Key`, lifecycle calls carry `revision`.
 *
 * This sits beside lib/portal/api.ts rather than inside it: that client serves the
 * portal's older shapes (bare arrays, `?tenantId=`), and the journey must not
 * inherit them.
 */

import { BACKEND_URL } from "@/lib/portal/supabase"

import { companyEntitlementPath, companyExceptionsPath, companyStatusPath, invitationStatusPath, operatorStatusPath } from "./paths"
import { asPage } from "./list-shape"
import { canonicalFieldType, isChoiceType, questionChoices as fieldQuestionChoices } from "./field-types"
import { definitionFromSections } from "./form-definition"
import { RETRY_DELAY_MS, shouldRetry } from "./retry"

export { definitionFromSections } from "./form-definition"
import { tenantQuery } from "./tenant-query"

export class JourneyApiError extends Error {
  readonly status: number
  readonly code: string
  readonly messageAr: string | null
  readonly requestId: string | null
  readonly details: Record<string, unknown> | null
  constructor(status: number, code: string, message: string, extra: { messageAr?: string | null; requestId?: string | null; details?: Record<string, unknown> | null } = {}) {
    super(message)
    this.name = "JourneyApiError"
    this.status = status
    this.code = code
    this.messageAr = extra.messageAr ?? null
    this.requestId = extra.requestId ?? null
    this.details = extra.details ?? null
  }
  /** True when the record moved under the caller and the screen must reload it. */
  get isStale() {
    return this.code === "stale_revision" || this.status === 409
  }
}

export interface JourneyCallOptions {
  accessToken: string
  /** Required for every company-scoped call; sent as X-Tenant-Id. */
  tenantId?: string | null
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"
  body?: unknown
  query?: Record<string, string | number | boolean | undefined | null>
  idempotencyKey?: string
  /** Lifecycle writes: the revision the caller read. A mismatch is a 409 stale_revision. */
  revision?: number
  lang?: "en" | "ar"
  signal?: AbortSignal
  timeoutMs?: number
}

const DEFAULT_TIMEOUT_MS = 20000

function queryString(query: JourneyCallOptions["query"]): string {
  if (!query) return ""
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === "") continue
    search.set(key, String(value))
  }
  const text = search.toString()
  return text ? `?${text}` : ""
}

function randomKey(): string {
  const bytes = new Uint8Array(16)
  if (typeof crypto !== "undefined" && "getRandomValues" in crypto) crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")
}

/** One journey call. Throws JourneyApiError on any non-2xx, so callers branch on `code`. */
export async function journeyCall<T>(path: string, options: JourneyCallOptions): Promise<T> {
  const base = BACKEND_URL.replace(/\/+$/, "")
  const method = options.method ?? "GET"
  const headers: Record<string, string> = {
    accept: "application/json",
    authorization: `Bearer ${options.accessToken}`,
    "accept-language": options.lang ?? "en",
  }
  if (options.tenantId) headers["x-tenant-id"] = options.tenantId
  if (options.body !== undefined) headers["content-type"] = "application/json"
  if (options.idempotencyKey) headers["idempotency-key"] = options.idempotencyKey
  if (options.revision !== undefined) headers["if-match"] = String(options.revision)
  const url = `${base}${path}${queryString(tenantQuery(path, options.tenantId, options.query))}`

  let response: Response
  let text = ""
  for (let attempt = 0; ; attempt++) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? DEFAULT_TIMEOUT_MS)
    try {
      response = await fetch(url, {
        method,
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        cache: "no-store",
        signal: options.signal ?? controller.signal,
      })
      text = await response.text().catch(() => "")
    } catch (error) {
      clearTimeout(timer)
      const aborted = controller.signal.aborted
      throw new JourneyApiError(0, aborted ? "request_timeout" : "request_offline", aborted ? "The request timed out." : "The request did not reach the server.")
    }
    clearTimeout(timer)
    if (!shouldRetry(method, response.status, attempt)) break
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS))
  }

  const payload = text ? (JSON.parse(text) as unknown) : null

  if (!response.ok) {
    const envelope = (payload ?? {}) as { code?: unknown; error?: { code?: unknown; message?: unknown; messageAr?: unknown; details?: unknown; requestId?: unknown } }
    const code = typeof envelope.error?.code === "string" ? envelope.error.code : typeof envelope.code === "string" ? envelope.code : `http_${response.status}`
    const message = typeof envelope.error?.message === "string" ? envelope.error.message : code
    throw new JourneyApiError(response.status, code, message, {
      messageAr: typeof envelope.error?.messageAr === "string" ? envelope.error.messageAr : null,
      requestId: typeof envelope.error?.requestId === "string" ? envelope.error.requestId : null,
      details: envelope.error?.details && typeof envelope.error.details === "object" ? (envelope.error.details as Record<string, unknown>) : null,
    })
  }
  return payload as T
}

/** A list page. `nextCursor` is opaque: send it back exactly as received. */
export interface Page<T> {
  items: T[]
  nextCursor: string | null
}

/** Every page of a list, following nextCursor verbatim. Capped so a bad cursor cannot loop forever. */
export async function journeyListAll<T>(path: string, options: JourneyCallOptions, maxPages = 50): Promise<T[]> {
  const all: T[] = []
  let cursor: string | null = null
  for (let page = 0; page < maxPages; page++) {
    const result: Page<T> = asPage<T>(await journeyCall<Page<T> | T[]>(path, { ...options, query: { ...options.query, limit: 100, cursor: cursor ?? undefined } }))
    const items = Array.isArray(result?.items) ? result.items : []
    all.push(...items)
    cursor = result?.nextCursor ?? null
    if (!cursor || items.length === 0) break
  }
  return all
}

/* ---------------------------------------------------------------- identity */

export interface Me {
  personId: string
  name: string
  nameAr: string | null
  email: string
  membershipRole: string | null
  companyId: string | null
  platformRole: string | null
  defaultRoute: string
  locale: string
}

export interface TenantChoice {
  id: string
  code: string
  name: string
  nameAr: string | null
  status: string
  role: string
}

export interface CapabilityItem {
  capabilityKey: string
  effective: "allowed" | "denied" | "expired"
  reasonKey: string
  scopeType?: string
  scopeDetail?: string
  scopeDetailAr?: string
  explicitDenyReason?: string
  explicitDenyReasonAr?: string
}

export interface CapabilityEnvelopeResponse {
  items: CapabilityItem[]
  delegatedSiteIds?: string[]
}

export const getMe = (accessToken: string) => journeyCall<Me>("/v1/me", { accessToken })
export const getMyTenants = (accessToken: string) => journeyCall<Page<TenantChoice>>("/v1/me/tenants", { accessToken })
export const getMyCapabilities = (accessToken: string, tenantId?: string | null) =>
  // The route reads the tenant from a query parameter named tenantId (ParseUUIDPipe, 400 invalid_tenant_id without
  // it). Sending companyId answered 400 for every signed-in user, which the journey shell reports as a session it
  // could not load, on every screen.
  //
  // A platform operator has no company to scope the question to and cannot hold a membership, so the platform
  // workspace asks the tenantless route instead: /v1/me/capabilities could only ever refuse it, and every gated
  // control in the platform workspace read as denied, including the invitation button.
  tenantId
    ? journeyCall<CapabilityEnvelopeResponse>("/v1/me/capabilities", { accessToken, tenantId, query: { tenantId } })
    : journeyCall<CapabilityEnvelopeResponse>("/v1/me/platform-capabilities", { accessToken })

/* ------------------------------------------------------- company workspace */

export interface Site {
  id: string
  companyId: string
  code: string
  name: string
  nameAr: string | null
  location: string | null
  locationAr: string | null
  siteLeadName: string | null
  status: string
}

export interface OrgUnit {
  id: string
  companyId: string
  code: string
  name: string
  nameAr: string | null
  description: string | null
  descriptionAr: string | null
  siteIds: string[]
}

export interface Person {
  id: string
  name: string
  nameAr: string | null
  email: string
  jobTitle: string | null
  jobTitleAr: string | null
  /** Null when the person exists with no company membership role - the API returns that, so the screen must render it. */
  membershipRole: string | null
  primarySiteId: string | null
  primarySiteName?: string | null
  status: string
  engagementCount?: number
}

export interface Engagement {
  id: string
  personId: string
  personName?: string | null
  personNameAr?: string | null
  type: string
  isPrimary: boolean
  siteId: string
  siteName?: string | null
  orgUnitId: string
  orgUnitName?: string | null
  contractorCompany: string | null
  requiresInternalSupervisor: boolean
  internalSupervisorId: string | null
  supervisorName?: string | null
  startDate: string
  endDate: string | null
  status: string
  revision?: number
}

export interface AccessRule {
  id: string
  personId: string
  capabilityKey: string
  capabilityLabel: string
  capabilityLabelAr: string | null
  scopeType: "company" | "site" | "task"
  scopeDetail: string | null
  scopeDetailAr: string | null
  rule: "inherited" | "allowed" | "denied"
  explicitDenyReason?: string | null
  explicitDenyReasonAr?: string | null
}

export interface CompanyInvitation {
  id: string
  recipientName: string
  email: string
  roleLabel: string
  siteScope: string | null
  issuedDate: string
  expiresDate: string
  status: string
}

export interface ModuleEntitlement {
  id: string
  moduleKey: string
  name: string
  nameAr: string | null
  state: "enabled" | "disabled" | "planned"
  durationDays: number
  grantedDate: string | null
  expiresDate: string | null
}

export interface SuperadminException {
  id: string
  targetPersonId: string
  targetPersonName: string
  capabilityName: string
  capabilityNameAr: string | null
  rationale: string
  expiresDate: string
  configuredBy: string
  active: boolean
}

export const listSites = (options: JourneyCallOptions) => journeyCall<Page<Site>>("/v1/sites", options)
export interface SiteWrite {
  name: string
  nameAr: string
  code: string
  location: string | null
  locationAr: string | null
  siteLeadName: string | null
  status: "active" | "commissioning"
}
export const createSite = (options: JourneyCallOptions, body: SiteWrite) =>
  journeyCall<Site>("/v1/sites", { ...options, method: "POST", body })
export const updateSite = (id: string, options: JourneyCallOptions, body: Partial<SiteWrite>) =>
  journeyCall<Site>(`/v1/sites/${encodeURIComponent(id)}`, { ...options, method: "PATCH", body })
export const listOrgUnits = (options: JourneyCallOptions) => journeyCall<Page<OrgUnit>>("/v1/org-units", options)
export interface OrgUnitWrite {
  code: string
  name: string
  nameAr: string
  description: string | null
  descriptionAr: string | null
  linkedSiteIds: string[]
}
export const createOrgUnit = (options: JourneyCallOptions, body: OrgUnitWrite) =>
  journeyCall<OrgUnit>("/v1/org-units", { ...options, method: "POST", body })
export const updateOrgUnit = (id: string, options: JourneyCallOptions, body: Partial<OrgUnitWrite>) =>
  journeyCall<OrgUnit>(`/v1/org-units/${encodeURIComponent(id)}`, { ...options, method: "PATCH", body })
/** Replace the unit's site links. Removing a link deletes neither the unit nor the site. */
export const setOrgUnitSites = (id: string, options: JourneyCallOptions, siteIds: string[]) =>
  journeyCall<{ siteIds: string[] }>(`/v1/org-units/${encodeURIComponent(id)}/sites`, { ...options, method: "PUT", body: { siteIds } })
export const listPeople = (options: JourneyCallOptions) => journeyCall<Page<Person>>("/v1/people", options)
export interface PersonWrite {
  name: string
  nameAr?: string
  email: string
  jobTitle?: string | null
  jobTitleAr?: string | null
  membershipRole: string
  primarySiteId: string | null
}
export const addPerson = (options: JourneyCallOptions, body: PersonWrite) =>
  journeyCall<Person>("/v1/people", { ...options, method: "POST", body })
export const setPersonStatus = (id: string, options: JourneyCallOptions, status: "active" | "suspended") =>
  journeyCall<Person>(`/v1/people/${encodeURIComponent(id)}/status`, { ...options, method: "PATCH", body: { status } })
export const listEngagements = (options: JourneyCallOptions) => journeyCall<Page<Engagement>>("/v1/engagements", options)
export const listAccessRules = (options: JourneyCallOptions) => journeyCall<Page<AccessRule>>("/v1/access-rules", options)

/**
 * The permission catalogue: every capability key with its names, read-only. Guarded the
 * same way as the access rules it describes. A screen renders names from here instead of
 * composing them, because the catalogue is where the Arabic lives.
 */
export interface CatalogueEntry {
  permissionKey: string
  moduleKey: string | null
  featureKey: string | null
  labelEn: string | null
  labelAr: string | null
  moduleLabelEn: string | null
  moduleLabelAr: string | null
}

export const getPermissionCatalogue = (options: JourneyCallOptions) =>
  journeyCall<{ items: CatalogueEntry[] }>("/v1/access-rules/catalogue", options)
/** Change one rule. A deny without a reason is refused by the server (deny_reason_required). */
export const updateAccessRule = (id: string, options: JourneyCallOptions, body: { rule: "inherited" | "allowed" | "denied"; explicitDenyReason?: string }) =>
  journeyCall(`/v1/access-rules/${encodeURIComponent(id)}`, { ...options, method: "PATCH", body })

/**
 * Create one rule. The server decides authority (iam.access_rules.manage), refuses a deny without a reason, a
 * capability key the catalogue does not carry, and a person who is not a member of this company. `inherited` is not
 * offered: an inherited rule is the absence of a row, which is what the PATCH route deletes.
 */
export interface AccessRuleCreate {
  personId: string
  capabilityKey: string
  scopeType?: "company" | "site" | "task"
  scopeId?: string
  rule: "allowed" | "denied"
  explicitDenyReason?: string
  /** YYYY-MM-DD. An expired row refuses rather than grants. */
  expiresAt?: string
}
export const createAccessRule = (options: JourneyCallOptions, body: AccessRuleCreate) =>
  journeyCall<AccessRule>("/v1/access-rules", { ...options, method: "POST", body })
export const resendCompanyInvitation = (id: string, options: JourneyCallOptions) =>
  journeyCall<CompanyInvitation>(`/v1/company-invitations/${encodeURIComponent(id)}/resend`, { ...options, method: "POST" })
export const listCompanyInvitations = (options: JourneyCallOptions) => journeyCall<Page<CompanyInvitation>>("/v1/company-invitations", options)
export const listCompanyEntitlements = (options: JourneyCallOptions) => journeyCall<Page<ModuleEntitlement>>("/v1/company/entitlements", options)
export const listCompanyExceptions = (options: JourneyCallOptions) => journeyCall<Page<SuperadminException>>("/v1/company/exceptions", options)

/** Issue a company invitation. Creates an externally visible record, so it carries an idempotency key. */
export const createInvitation = (
  options: JourneyCallOptions,
  body: { recipientName: string; email: string; roleLabel: string; siteScope: string | null },
) => journeyCall<CompanyInvitation>("/v1/company-invitations", { ...options, method: "POST", body, idempotencyKey: options.idempotencyKey ?? undefined })

/* --------------------------------------------------------------- platform */

export interface PlatformCompany {
  id: string
  code: string
  name: string
  nameAr: string | null
  legalName: string | null
  registrationNumber: string | null
  industry: string | null
  industryAr: string | null
  region: string | null
  regionAr: string | null
  timezone: string
  activeSince: string | null
  status: string
  primarySuperadminEmail: string | null
  profileComplete: boolean
  activeModuleCount?: number
}

export interface PlatformOperator {
  id: string
  name: string
  nameAr: string | null
  email: string
  role: string
  mfaStatus: string
  status: string
  addedAt: string
  lastActionEn: string | null
  lastActionAr: string | null
}

export interface PlatformInvitation {
  id: string
  recipientName: string
  email: string
  companyId: string
  companyName: string
  roleScope: string
  issuedAt: string
  expiresAt: string
  status: string
  /** Present on the issue response only: the token the invitee's acceptance link carries.
   *  It is never returned by the list, and the backend keeps only its hash. */
  acceptanceToken?: string | null
}

/** The acceptance link an operator hands the invitee. Minting one rotates the token: the previous link stops working,
 *  and the invitation keeps the expiry it was issued with. */
export interface PlatformInvitationLink {
  id: string
  token: string
  email: string
  companyId: string | null
  companyName: string | null
  expiresAt: string | null
}

export const linkPlatformInvitation = (id: string, options: JourneyCallOptions) =>
  journeyCall<PlatformInvitationLink>(`/v1/platform/invitations/${encodeURIComponent(id)}/link`, {
    ...options,
    method: "POST",
  })

export const listPlatformCompanies = (options: JourneyCallOptions) => journeyCall<Page<PlatformCompany>>("/v1/platform/companies", options)
export const listPlatformOperators = (options: JourneyCallOptions) => journeyCall<Page<PlatformOperator>>("/v1/platform/operators", options)
export const listPlatformInvitations = (options: JourneyCallOptions) => journeyCall<Page<PlatformInvitation>>("/v1/platform/invitations", options)

/** The read-only audit trail the console shows. There is no write counterpart: nothing can change a row. */
export interface PlatformAuditEvent {
  id: string | null
  at: string | null
  action: string | null
  outcome: string | null
  company: { id: string | null; name: string | null; code: string | null } | null
  actor: { id: string | null; name: string | null; email: string | null; platformRole: string | null; kind: string }
  recordType: string | null
  recordId: string | null
  summary: Record<string, unknown>
  correlationId: string | null
  /** The operator's own words for the change when the database recorded one (e.g. a suspension reason). */
  note: string | null
}

export const listPlatformAudit = (options: JourneyCallOptions & { action?: string; limit?: number }) =>
  journeyCall<Page<PlatformAuditEvent>>("/v1/platform/audit", {
    accessToken: options.accessToken,
    query: { ...(options.action ? { action: options.action } : {}), ...(options.limit ? { limit: String(options.limit) } : {}) },
  })

export interface CompanyProvision {
  name: string
  nameAr?: string
  code: string
  industry?: string
  region?: string
  superadminName: string
  superadminEmail: string
}

/**
 * Provision a tenant: creates the company, its default entitlement and a pending superadmin invitation in one transaction.
 * Provisioning is a creating call, so the backend requires an Idempotency-Key and answers 400 validation_failed without
 * one - which the dialog showed as "some fields are missing" while marking no field. The caller supplies the key so a
 * retry of the same attempt reuses it and cannot provision twice.
 */
export const provisionCompany = (options: JourneyCallOptions, body: CompanyProvision) =>
  journeyCall<{ id: string; code: string; entitlementId: string; invitationId: string; grantId: string }>("/v1/platform/companies", {
    ...options,
    method: "POST",
    body,
    idempotencyKey: options.idempotencyKey ?? newIdempotencyKey(),
  })

/**
 * The owner's read-only entry into a company it does not belong to. The database refuses anyone who is not the
 * platform owner, records the entry in the audit trail (platform.company.enter) and answers the company it entered,
 * so the screen has a name and a code to show even though the caller holds no membership there.
 */
export const enterPlatformCompany = (companyId: string, options: JourneyCallOptions) =>
  journeyCall<{ tenantId: string; name: string; code: string; access: string; enteredAt: string }>(
    `/v1/platform/companies/${encodeURIComponent(companyId)}/enter`,
    { ...options, method: "POST" },
  )

export const setCompanyStatus = (id: string, options: JourneyCallOptions, body: { status: "active" | "suspended"; reason: string }) =>
  journeyCall<PlatformCompany>(companyStatusPath(id), { ...options, method: "PATCH", body })

export const getPlatformCompany = (id: string, options: JourneyCallOptions) =>
  journeyCall<PlatformCompany & { entitlements: ModuleEntitlement[]; exceptions: SuperadminException[] }>(`/v1/platform/companies/${encodeURIComponent(id)}`, options)

/**
 * Patch one module's availability.
 *
 * The path segment is the entitlement: either the entitlement row id or the module
 * key, and this screen sends the module key because a platform operator knows the
 * module, not the row. Both are URL-encoded, so a key is safe in a path.
 * The hse_core (plan) to hse (access grant) mapping is the backend's job.
 */
export const patchEntitlement = (
  companyId: string,
  entitlementRef: string,
  options: JourneyCallOptions,
  body: { state?: "enabled" | "disabled" | "planned"; durationDays?: number; expiresDate?: string },
) =>
  journeyCall<ModuleEntitlement>(companyEntitlementPath(companyId, entitlementRef), {
    ...options,
    method: "PATCH",
    body,
  })

/**
 * Add a targeted exception for one company member.
 *
 * The beneficiary is a body field, not a path segment: `targetPersonId` or
 * `targetEmail`, and sending both or neither is a 400. This screen sends the email,
 * because a platform operator has no endpoint that lists another tenant's people
 * and asking for a membership id would be a field nobody can fill. The adapter below
 * is the only place that knows the wire field name, so adding an id path is one line.
 */
export interface ExceptionWrite {
  beneficiaryEmail: string
  capabilityName: string
  rationale: string
  expiresDate: string
}

export const addSuperadminException = (companyId: string, options: JourneyCallOptions, body: ExceptionWrite) =>
  journeyCall<SuperadminException>(companyExceptionsPath(companyId), {
    ...options,
    method: "POST",
    body: {
      targetEmail: body.beneficiaryEmail,
      capabilityName: body.capabilityName,
      rationale: body.rationale,
      expiresDate: body.expiresDate,
    },
  })

export const addPlatformOperator = (options: JourneyCallOptions, body: { name: string; email: string }) =>
  journeyCall<PlatformOperator>("/v1/platform/operators", { ...options, method: "POST", body })

/**
 * Operator status. The segment is the operator: its id, or the operator's email,
 * which this screen sends because that is what the row carries. Encoded, so the
 * address survives the path.
 */
export const setPlatformOperatorStatus = (operatorRef: string, options: JourneyCallOptions, body: { status: "active" | "deactivated" }) =>
  journeyCall<PlatformOperator>(operatorStatusPath(operatorRef), { ...options, method: "PATCH", body })

/**
 * Issuing an invitation is a creating call, so the backend requires an Idempotency-Key and answers
 * 400 validation_failed without one - which the screen showed as "some fields are missing" against the email
 * field. The caller supplies the key so a retry of the same attempt reuses it and cannot issue twice.
 */
export const issuePlatformInvitation = (
  options: JourneyCallOptions,
  body: { recipientName: string; email: string; companyId: string; roleScope: string },
) =>
  journeyCall<PlatformInvitation>("/v1/platform/invitations", {
    ...options,
    method: "POST",
    body,
    idempotencyKey: options.idempotencyKey ?? newIdempotencyKey(),
  })

/** A fresh key for one creating attempt. Random per attempt, and reused when that attempt is retried. */
export function newIdempotencyKey(): string {
  const c = globalThis.crypto
  if (c && typeof c.randomUUID === "function") return c.randomUUID()
  return `k-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

/**
 * Invitation status. The segment is the invitation id, or the recipient's email -
 * and an address alone is not unique, since the same person can be invited to two
 * tenants, so the email form must also carry `companyId` in the body. This screen
 * holds the invitation, so it sends the id.
 */
export const setPlatformInvitationStatus = (
  invitationRef: string,
  options: JourneyCallOptions,
  body: { status: "pending" | "revoked"; companyId?: string },
) => journeyCall<PlatformInvitation>(invitationStatusPath(invitationRef), { ...options, method: "PATCH", body })

/* -------------------------------------------------------------------- HSE */

export interface LibraryTemplate {
  id: string
  code: string
  category: string
  titleEn: string
  titleAr: string | null
  summaryEn: string
  summaryAr: string | null
  typicalUsersEn: string | null
  typicalUsersAr: string | null
  version: string
  updatedAt: string
  sectionCount: number
  questionCount: number
}

export interface CompanyFormSummary {
  id: string
  code: string
  titleEn: string
  titleAr: string | null
  revision: number
  status: string
  ownerName: string | null
  updatedAt: string
}

export interface InspectionSummary {
  id: string
  code: string
  titleEn: string
  titleAr: string | null
  formCode: string | null
  formRevision: number | null
  siteId: string
  siteName?: string | null
  inspectorId: string | null
  inspectorName?: string | null
  status: string
  scheduledDate: string | null
  completedDate: string | null
  inCurrentCohort: boolean
  facilityArea: string | null
}

export interface FindingSummary {
  id: string
  code: string
  titleEn: string
  titleAr: string | null
  severity: string
  status: string
  siteId: string
  siteName?: string | null
  ownerName?: string | null
  sourceInspectionId: string | null
  sourceInspectionCode?: string | null
  raisedDate: string
  dueDate: string | null
  linkedActionIds: string[]
}

export interface ActionSummary {
  id: string
  code: string
  titleEn: string
  titleAr: string | null
  priority: string
  status: string
  siteId: string
  siteName?: string | null
  assigneeId: string | null
  assigneeName?: string | null
  reviewerId: string | null
  reviewerName?: string | null
  sourceFindingCode?: string | null
  sourceInspectionCode?: string | null
  dueDate: string | null
  revision: number
  lastReturnReason?: string | null
}

export const listLibraryTemplates = (options: JourneyCallOptions) => journeyCall<Page<LibraryTemplate>>("/v1/library/templates", options)
export const getLibraryTemplate = (id: string, options: JourneyCallOptions) => journeyCall<LibraryTemplate & { sections: unknown[] }>(`/v1/library/templates/${encodeURIComponent(id)}`, options)
/** Copy a starter template into the company library as an independent draft. */
export const copyTemplateToCompany = (options: JourneyCallOptions, body: { templateId: string; titleEn?: string; titleAr?: string }) =>
  journeyCall<CompanyFormSummary>("/v1/forms/from-template", { ...options, method: "POST", body })
/**
 * GET /v1/forms reads the tenant from a query parameter (ParseUUIDPipe, 400 invalid_tenant_id without it), unlike the
 * other lists, which read the X-Tenant-Id header. Sending only the header made this call answer 400, which is why the
 * start-inspection screen could not load its published forms.
 */
export const listForms = (options: JourneyCallOptions) =>
  journeyCall<Page<CompanyFormSummary> | CompanyFormSummary[]>("/v1/forms", {
    ...options,
    query: { ...(options.query ?? {}), tenantId: options.tenantId ?? undefined },
  }).then(asPage)
export interface FormQuestion {
  id: string
  code: string
  promptEn: string
  promptAr: string
  helpEn?: string | null
  helpAr?: string | null
  fieldType: string
  required: boolean
  options?: string[] | null
  optionsAr?: string[] | null
  autoFlagOnUnsafe: boolean
  unsafeTriggerValue?: string | null
  defaultFindingSeverity: string | null
  evidenceRequiredOnFlag: boolean
  conditionalRule?: {
    dependsOnQuestionCode: string
    operator: "equals" | "not_equals"
    value: string
    effect: "show" | "require" | "require_evidence"
  } | null
  scoringWeight?: number | null
  formulaExpression?: string | null
}

export interface FormSection {
  id: string
  code: string
  titleEn: string
  titleAr: string
  descriptionEn?: string | null
  descriptionAr?: string | null
  isRepeatingGroup: boolean
  questions: FormQuestion[]
}

export interface CompanyForm {
  id: string
  companyId: string
  code: string
  sourceTemplateId: string | null
  titleEn: string
  titleAr: string
  summaryEn: string | null
  summaryAr: string | null
  revision: number
  status: string
  ownerName: string | null
  updatedAt: string
  category?: string | null
  sections: FormSection[]
  /** The stored definition, passed through untouched by the form route. The builder reads select choices from it. */
  definition?: FormDefinitionLike | null
}

export interface FormDefinitionLike {
  questions?: Array<{
    id?: string | null
    config?: { choices?: Array<{ label?: { en?: string | null; ar?: string | null } | null }> | null } | null
  }> | null
  sections?: Array<{
    questions?: Array<{
      id?: string | null
      config?: { choices?: Array<{ label?: { en?: string | null; ar?: string | null } | null }> | null } | null
    }> | null
  } | null> | null
}

/** The choices a select question carries, read from the stored definition (see field-types.ts). */
export const questionChoices = fieldQuestionChoices

export const getForm = (id: string, options: JourneyCallOptions) => journeyCall<CompanyForm>(`/v1/forms/${encodeURIComponent(id)}`, options)

/** PUT /v1/forms/{id}: the contract body, with the revision the caller read. */
export const saveForm = (
  id: string,
  options: JourneyCallOptions,
  body: { titleEn: string; titleAr?: string; category?: string | null; expectedRevision: number; sections: FormSection[] },
) =>
  journeyCall<CompanyForm>(`/v1/forms/${encodeURIComponent(id)}`, {
    ...options,
    method: "PUT",
    body: {
      expectedRevision: body.expectedRevision,
      title: { en: body.titleEn, ar: body.titleAr ?? body.titleEn },
      category: body.category ?? "inspection",
      definition: definitionFromSections(body.sections),
      languages: ["en", "ar"],
    },
  })

/**
 * The definition the database stores, rebuilt from the sections the builder edits.
 *
 * The two shapes are not the same and were never meant to be: the builder works on {titleEn, titleAr, questions[]}
 * because that is what it renders, and the definition keeps one flat questions list beside the sections that name
 * their question ids. Both the save and the validate routes take the definition, so this is the one place that turns
 * one into the other.
 */
/** POST /v1/forms/validate takes the same definition the save does, not the builder's sections. */
export const validateForm = (
  options: JourneyCallOptions,
  body: { titleEn: string; titleAr?: string; sections: FormSection[] },
) =>
  journeyCall<{ valid: boolean; errors: Array<{ path: string; code: string; messageEn: string; messageAr: string | null }> }>("/v1/forms/validate", {
    ...options,
    method: "POST",
    body: {
      tenantId: options.tenantId,
      title: { en: body.titleEn, ar: body.titleAr ?? body.titleEn },
      definition: definitionFromSections(body.sections),
      languages: ["en", "ar"],
    },
  })

/**
 * POST /v1/forms takes the contract body: a bilingual title, a category, a definition and the languages. The code is
 * not the caller's to send - the database assigns FRM-### and the list shows it. This used to post {code, titleEn,
 * titleAr}, which the route rejected in validation before it reached the database, so every attempt to create a form
 * failed with a message that said nothing about why.
 */
export const createForm = (
  options: JourneyCallOptions,
  body: { titleEn: string; titleAr?: string; category?: string },
) => {
  const sectionId = `section_${crypto.randomUUID()}`
  const definition = {
    sections: [{ id: sectionId, title: { en: "Section 1", ar: "القسم 1" }, description: { en: "", ar: "" }, questionIds: [] }],
    questions: [],
    reviewStages: [],
  }
  return journeyCall<{ id: string }>("/v1/forms", {
    ...options,
    method: "POST",
    body: {
      tenantId: options.tenantId,
      title: { en: body.titleEn, ar: body.titleAr ?? body.titleEn },
      category: body.category ?? "inspection",
      definition,
      languages: ["en", "ar"],
    },
    idempotencyKey: options.idempotencyKey,
  })
}
/**
 * POST /v1/forms/{id}/clone. The route takes an optional bilingual title and nothing else, and the global validation
 * pipe rejects any property the DTO does not declare, so this sends no body at all: it used to send {fromRevision},
 * which made every clone of a published revision fail with 400 "property fromRevision should not exist".
 */
export const cloneForm = (id: string, options: JourneyCallOptions) =>
  journeyCall<{ id: string; revision: number }>(`/v1/forms/${encodeURIComponent(id)}/clone`, { ...options, method: "POST" })
export const publishForm = (id: string, options: JourneyCallOptions, revision: number) =>
  journeyCall<{ version: number; publishedAt: string }>(`/v1/forms/${encodeURIComponent(id)}/publish`, { ...options, method: "POST", body: { revision } })

export interface EngagementWrite {
  personId: string
  type: string
  isPrimary: boolean
  siteId: string
  orgUnitId: string
  contractorCompany: string | null
  requiresInternalSupervisor: boolean
  internalSupervisorId: string | null
  startDate: string
  endDate: string | null
}
export const saveEngagement = (options: JourneyCallOptions, body: EngagementWrite, id?: string) =>
  id
    ? journeyCall<Engagement>(`/v1/engagements/${encodeURIComponent(id)}`, { ...options, method: "PATCH", body })
    : journeyCall<Engagement>("/v1/engagements", { ...options, method: "POST", body })
export const addSupervisorNote = (id: string, options: JourneyCallOptions, text: string) =>
  journeyCall<{ id: string; authorName: string; createdAt: string; text: string }>(`/v1/engagements/${encodeURIComponent(id)}/notes`, {
    ...options,
    method: "POST",
    body: { text },
  })
export const listSupervisorNotes = (id: string, options: JourneyCallOptions) =>
  journeyCall<Page<{ id: string; authorName: string; createdAt: string; text: string }>>(`/v1/engagements/${encodeURIComponent(id)}/notes`, options)
export const listInspections = (options: JourneyCallOptions) =>
  journeyCall<Page<InspectionSummary> | InspectionSummary[]>("/v1/inspections", options).then(asPage)
/**
 * GET /v1/inspections/{id} answers the inspection row and its responses. It does not carry derivedFindingIds or
 * reviewNote - the findings live on /v1/inspections/{id}/findings - so they are optional here and every screen must
 * treat them as such. They were declared required, and the detail page crashed on the missing array.
 */
export const getInspection = (id: string, options: JourneyCallOptions) =>
  journeyCall<InspectionSummary & { responses: unknown[]; derivedFindingIds?: string[]; reviewNote?: string | null }>(
    `/v1/inspections/${encodeURIComponent(id)}`,
    options,
  )

export interface InspectionResponse {
  questionId: string
  questionCode: string
  sectionTitleEn: string
  sectionTitleAr: string | null
  promptEn: string
  promptAr: string | null
  value: string
  flagged: boolean
  flagNote: string | null
  suggestedSeverity: string | null
  evidence: Array<{ id: string; fileName?: string | null; url?: string | null }>
}

export const createInspection = (
  options: JourneyCallOptions,
  body: { formId: string; siteId: string; facilityArea: string | null; inspectorId: string | null; titleEn?: string },
) => journeyCall<{ id: string; code: string; status: string; responses: InspectionResponse[]; revision: number }>("/v1/inspections", { ...options, method: "POST", body })

/**
 * Save the response array without changing status. The server bumps the revision
 * on every save and the database RPC does not return the new value, so the API
 * reads it back: the caller must keep the revision from THIS response and send it
 * on the next save, or the following save comes back 409 stale_revision.
 */
export const saveInspectionDraft = (id: string, options: JourneyCallOptions, body: { responses: InspectionResponse[]; revision: number }) =>
  journeyCall<{ savedAt: string; answeredCount: number; totalCount: number; revision: number }>(`/v1/inspections/${encodeURIComponent(id)}/responses`, { ...options, method: "PUT", body })

export const submitInspection = (id: string, options: JourneyCallOptions, body: { responses: InspectionResponse[]; revision: number }) =>
  journeyCall<{ status: string; derivedFindingIds: string[]; codes: string[] }>(`/v1/inspections/${encodeURIComponent(id)}/submit`, { ...options, method: "POST", body })
export const listFindings = (options: JourneyCallOptions) =>
  journeyCall<Page<FindingSummary> | FindingSummary[]>("/v1/findings", options).then(asPage)
export const getFinding = (id: string, options: JourneyCallOptions) => journeyCall<FindingSummary & { timeline: unknown[]; evidence: unknown[] }>(`/v1/findings/${encodeURIComponent(id)}`, options)
export const listActions = (options: JourneyCallOptions) =>
  journeyCall<Page<ActionSummary> | ActionSummary[]>("/v1/actions", options).then(asPage)
export const getAction = (id: string, options: JourneyCallOptions) => journeyCall<ActionSummary & { timeline: unknown[]; evidence: unknown[] }>(`/v1/actions/${encodeURIComponent(id)}`, options)

export interface ActionCreate {
  findingId: string
  titleEn: string
  titleAr?: string
  scopeDescriptionEn: string
  priority: string
  assigneeId: string
  reviewerId: string
  dueDate: string
}

/** Create a corrective action from a finding. The server refuses an assignee who is also the reviewer. */
export const createAction = (options: JourneyCallOptions, body: ActionCreate) =>
  journeyCall<{ id: string; code: string }>("/v1/actions", { ...options, method: "POST", body })

export type ActionTransitionTo = "in_progress" | "closure_requested" | "closed"

export interface ActionTransition {
  to: ActionTransitionTo
  note?: string
  /** Required when returning a closure request to the assignee. */
  reason?: string
  attachEvidence?: boolean
}

/**
 * A lifecycle move. It carries the revision the screen read, so a concurrent
 * change comes back as 409 stale_revision instead of overwriting someone's work.
 */
export const transitionAction = (id: string, options: JourneyCallOptions, body: ActionTransition) =>
  journeyCall<ActionSummary>(`/v1/actions/${encodeURIComponent(id)}/transitions`, {
    ...options,
    method: "POST",
    // The backend's ActionTransitionDto requires the revision in the body (@AsciiInt @IsInt @Min(1)). The if-match
    // header alone answers 400 validation_failed, which the case file showed as "The action could not be updated."
    body: { ...body, revision: options.revision },
    revision: options.revision,
  })

/* ------------------------------------------------------------- aggregates */

export interface CompanyHomeDashboard {
  asOfDate: string
  readiness: {
    /**
     * A readiness step carries both languages and a state key. The screen picks the
     * language and words the state itself: the API never sends "Complete" as text.
     */
    steps: Array<{
      number: number
      key: string
      titleEn: string
      titleAr: string | null
      detailEn: string | null
      detailAr: string | null
      /** complete | action_needed | in_progress */
      status: string
      ctaEn: string | null
      ctaAr: string | null
      route: string | null
      /** The figure the step counts, when it counts one. */
      count?: number | null
    }>
    completedCount: number
    totalCount: number
    percentage: number
  }
  siteRollups: Array<{ siteId: string; code: string; name: string; orgUnitLinkCount: number; peopleCount: number; supervisorCoveragePct: number; openFindingsCount: number; cohortInspectionsTotal: number; cohortInspectionsCompleted: number; inspectionCompletionPct: number }>
  entitlements: ModuleEntitlement[]
  /**
   * An activity row names what happened, in both languages. There is no person and no
   * initials on the wire: the old actor fields carried the English action text.
   */
  activity: Array<{
    id: string
    timestamp: string
    category: string
    summaryEn: string
    summaryAr: string | null
    actorName: string | null
    actorInitials: string | null
    actorRole: string | null
    targetRoute: string | null
  }>
}

export interface HseOverviewDashboard {
  asOfDate: string
  inspections: { total: number; completed: number; inProgress: number; queued: number; cohortCompleted: number; cohortTotal: number; cohortCompletionPct: number; overallCompletionPct: number; targetPct: number; deltaFromTarget: number }
  findings: { total: number; open: number; underReview: number; closed: number; criticalOpen: number }
  actions: { total: number; open: number; inProgress: number; closureRequested: number; closed: number; active: number; overdue: number; oldestOverdueDays: number; closedPct: number }
  pipeline: { stages: Array<{ key: string; count: number }> }
  /**
   * The queue names a due date and a bucket, never a sentence: the screen composes
   * "due today" or "3 days overdue" in the page's language from `dueBucket` and
   * `dueInDays`. `dueBucket` is overdue | today | in_days.
   */
  interventionQueue: Array<{
    id: string
    type: string
    code: string | null
    title: string
    siteId: string | null
    priority: string
    dueDate: string | null
    /** dueDate minus the dashboard's own asOfDate: negative past due, 0 today. */
    daysUntilDue: number | null
    /** overdue | today | in_days, derived by the API; null when there is no day count. */
    dueBucket: string | null
    route: string
  }>
  charts: { raisedVsClosed: Array<{ weekStart: string; raised: number; closed: number }>; completionBySite: Array<{ siteId: string; name: string; pct: number; belowTarget: boolean }> }
}

export const getCompanyHomeDashboard = (options: JourneyCallOptions) => journeyCall<CompanyHomeDashboard>("/v1/dashboard/company-home", options)
export const getHseOverviewDashboard = (options: JourneyCallOptions) => journeyCall<HseOverviewDashboard>("/v1/dashboard/hse-overview", options)

export interface ReportDefinition {
  metricKey: string
  labelEn: string
  labelAr: string | null
  numeratorEn: string
  numeratorAr: string | null
  denominatorEn: string
  denominatorAr: string | null
  roundingEn: string
  roundingAr: string | null
  /** An identifier, not copy: the view the figure is read from. */
  source: string
}

export const getReportDefinitions = (options: JourneyCallOptions) => journeyCall<Page<ReportDefinition>>("/v1/reports/definitions", options)

export type ReportDataset = "inspections" | "findings" | "actions"

/**
 * The CSV export is a file, not JSON: the caller gets the bytes and the file name
 * the server chose, so the download keeps the server's UTF-8 BOM and its name.
 */
export async function downloadReportCsv(dataset: ReportDataset, options: JourneyCallOptions): Promise<{ blob: Blob; fileName: string }> {
  const base = BACKEND_URL.replace(/\/+$/, "")
  const headers: Record<string, string> = { authorization: `Bearer ${options.accessToken}` }
  if (options.tenantId) headers["x-tenant-id"] = options.tenantId
  const response = await fetch(`${base}/v1/reports/${dataset}.csv${queryString(options.query)}`, { headers, cache: "no-store" })
  if (!response.ok) {
    const text = await response.text().catch(() => "")
    let code = `http_${response.status}`
    try {
      const parsed = JSON.parse(text) as { error?: { code?: string } }
      if (parsed?.error?.code) code = parsed.error.code
    } catch {
      /* a CSV endpoint that failed with a non-JSON body: the status is all we have */
    }
    throw new JourneyApiError(response.status, code, code)
  }
  const disposition = response.headers.get("content-disposition") ?? ""
  const match = /filename="?([^";]+)"?/.exec(disposition)
  return { blob: await response.blob(), fileName: match?.[1] ?? `sentriq-${dataset}.csv` }
}
