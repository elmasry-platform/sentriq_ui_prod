import { BACKEND_URL, SUPABASE_ANON_KEY, SUPABASE_URL } from "./supabase.ts"

export type MembershipLevel = "company_superadmin" | "company_admin" | "employee"

export interface CapabilitiesProfile {
  user: { id: string; email?: string }
  tenantId: string
  membership: {
    id: string
    level: MembershipLevel
    status: string
    displayName: string | null
    siteIds: string[]
    functionalRoles: string[]
  } | null
  entitlements: { entitlement_kind: string; entitlement_key: string; entitled: boolean }[] | null
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status; this.name = "ApiError" }
}

/** Every portal call has a 20 s limit. A hung server becomes ApiError "request_timeout" (a screen error with Retry), never an endless loader. */
export const PORTAL_TIMEOUT_MS = 20000
let timeoutMs = PORTAL_TIMEOUT_MS
/** Tests only. */
export function setPortalTimeoutForTest(ms: number) { timeoutMs = ms }
async function timedFetch(url: string, init: RequestInit): Promise<Response> {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), timeoutMs)
  try { return await fetch(url, { ...init, signal: ctl.signal }) }
  catch (e) { throw new ApiError(0, ctl.signal.aborted ? "request_timeout" : "request_offline") }
  finally { clearTimeout(timer) }
}

const backendBase = () => BACKEND_URL.replace(/\/+$/, "")
const supabaseBase = () => SUPABASE_URL.replace(/\/+$/, "")

async function parse(res: Response) {
  const body = await res.json().catch(() => null)
  if (!res.ok) {
    // Backend answers with a lowercase `code` (for example invalid_tenant_id). Key on it first; PostgREST codes (42501, P0001) are not used.
    const code = body && typeof body.code === "string" && /^[a-z][a-z0-9_]+$/.test(body.code) ? body.code : null
    const message = code ?? (res.status === 401 ? "request_failed_401" : body && typeof body.message === "string" ? body.message : `request_failed_${res.status}`)
    throw new ApiError(res.status, message)
  }
  return body
}

/** Capabilities profile from the trusted backend (verifies the token server-side). */
export async function getCapabilities(accessToken: string, tenantId: string): Promise<CapabilitiesProfile> {
  const res = await timedFetch(`${backendBase()}/v1/me/capabilities?tenantId=${encodeURIComponent(tenantId)}`, {
    headers: { authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  })
  return parse(res)
}

export async function authorize(accessToken: string, tenantId: string, permissionKey: string, action: string, siteId?: string): Promise<boolean> {
  const res = await timedFetch(`${backendBase()}/v1/authorize`, {
    method: "POST",
    headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
    body: JSON.stringify({ tenantId, permissionKey, action, ...(siteId ? { siteId } : {}) }),
    cache: "no-store",
  })
  const body = await parse(res)
  return body.allowed === true
}

/** Direct audited PostgREST RPC with the caller's own token (RLS enforced in the DB). */
export async function rpc<T>(fn: string, args: Record<string, unknown>, accessToken: string): Promise<T> {
  const res = await timedFetch(`${supabaseBase()}/rest/v1/rpc/${encodeURIComponent(fn)}`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_ANON_KEY,
      authorization: `Bearer ${accessToken}`,
      "content-type": "application/json",
      "Content-Profile": "api",
      "Accept-Profile": "api",
    },
    body: JSON.stringify(args),
    cache: "no-store",
  })
  return parse(res)
}

export async function select<T>(resource: string, query: Record<string, string>, accessToken: string): Promise<T> {
  const params = new URLSearchParams(query)
  const res = await timedFetch(`${supabaseBase()}/rest/v1/${encodeURIComponent(resource)}?${params}`, {
    headers: { apikey: SUPABASE_ANON_KEY, authorization: `Bearer ${accessToken}`, "Accept-Profile": "api" },
    cache: "no-store",
  })
  return parse(res)
}

/** A module entitlement that the backend explicitly turned off. Absent rows mean "not stated", which the screen treats as allowed. */
export function moduleExplicitlyDisabled(caps: CapabilitiesProfile | null | undefined, key: string): boolean {
  const rows = caps?.entitlements
  if (!Array.isArray(rows)) return false
  const row = rows.find((r) => r && (r.entitlement_key === key || r.entitlement_key === `module.${key}`) && (r.entitlement_kind === "module" || r.entitlement_kind === "module_key"))
  return Boolean(row && row.entitled === false)
}

/* ---- Findings and corrective actions: the HSE loop the inspection feeds ---- */

export interface FindingRow {
  id: string
  workspaceId: string
  siteId: string
  inspectionId: string
  questionId: string | null
  title: string
  description: string | null
  priority: string
  status: string
  createdAt: string
}

export interface ActionRow {
  id: string
  workspaceId: string
  siteId: string
  findingId: string
  inspectionId: string
  title: string
  description: string | null
  ownerMembershipId: string | null
  ownerId: string | null
  priority: string
  status: string
  responseDueAt: string | null
  planDueAt: string | null
  closureDueAt: string | null
  revision: number
  createdAt: string
  updatedAt: string
}

export interface ActionUpdateRow {
  id: string
  workspaceId: string
  actionId: string
  actorId: string | null
  status: string
  comment: string | null
  at: string
  /** The acting person's name, resolved by the database for anyone who may read this history. */
  actorName?: string | null
  actorMembershipId?: string | null
}

async function backendCall<T>(path: string, accessToken: string, init?: RequestInit): Promise<T> {
  const res = await timedFetch(`${backendBase()}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${accessToken}`,
      ...(init?.body ? { "content-type": "application/json" } : {}),
    },
    cache: "no-store",
  })
  return (await parse(res)) as T
}

const qs = (params: Record<string, string | number | undefined>) => {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === "") continue
    search.set(key, String(value))
  }
  const text = search.toString()
  return text ? `?${text}` : ""
}

export function getFindings(
  accessToken: string,
  tenantId: string,
  opts: { inspectionId?: string; status?: string; limit?: number; offset?: number } = {},
): Promise<FindingRow[]> {
  return backendCall<FindingRow[]>(`/v1/findings${qs({ tenantId, ...opts })}`, accessToken)
}

export function getActions(
  accessToken: string,
  tenantId: string,
  opts: { inspectionId?: string; findingId?: string; status?: string; mine?: "true" | "false"; limit?: number; offset?: number } = {},
): Promise<ActionRow[]> {
  return backendCall<ActionRow[]>(`/v1/actions${qs({ tenantId, ...opts })}`, accessToken)
}

export function getAction(accessToken: string, tenantId: string, id: string): Promise<ActionRow> {
  return backendCall<ActionRow>(`/v1/actions/${encodeURIComponent(id)}${qs({ tenantId })}`, accessToken)
}

export function getActionUpdates(accessToken: string, tenantId: string, id: string): Promise<ActionUpdateRow[]> {
  return backendCall<ActionUpdateRow[]>(`/v1/actions/${encodeURIComponent(id)}/updates${qs({ tenantId })}`, accessToken)
}

export function createAction(
  accessToken: string,
  body: {
    tenantId: string
    findingId: string
    ownerMembershipId: string
    title?: string
    description?: string
    priority?: string
    responseDueAt?: string
    planDueAt?: string
    closureDueAt?: string
  },
): Promise<{ id: string }> {
  return backendCall<{ id: string }>(`/v1/actions`, accessToken, { method: "POST", body: JSON.stringify(body) })
}

export function updateAction(
  accessToken: string,
  id: string,
  body: { tenantId: string; expectedRevision: number; status?: string; ownerMembershipId?: string; responseDueAt?: string; planDueAt?: string; closureDueAt?: string },
): Promise<{ revision: number }> {
  return backendCall<{ revision: number }>(`/v1/actions/${encodeURIComponent(id)}`, accessToken, {
    method: "PATCH",
    body: JSON.stringify(body),
  })
}

export function addActionComment(accessToken: string, id: string, body: { tenantId: string; comment: string }): Promise<unknown> {
  return backendCall<unknown>(`/v1/actions/${encodeURIComponent(id)}/comments`, accessToken, {
    method: "POST",
    body: JSON.stringify(body),
  })
}

/* ---- Dashboard and reports: the numbers the database computes for this caller ---- */

export interface DashboardSummary {
  inspectionsTotal: number
  inspectionsByStatus: Record<string, number>
  findingsTotal: number
  findingsBySite: { siteId: string | null; site: string; count: number }[]
  findingsByPriority: Record<string, number>
  actionsTotal: number
  actionsByStatus: Record<string, number>
  actionsOverdue: number
  recentInspections: {
    id: string
    title: string
    status: string
    site: string
    submittedAt: string | null
    inspectorName: string
  }[]
}

export interface FindingReportRow {
  id: string
  site: string
  title: string
  answer: string
  priority: string
  status: string
  raisedAt: string
  inspectionTitle: string
}

export interface ActionReportRow {
  id: string
  site: string
  title: string
  ownerName: string
  priority: string
  status: string
  dueAt: string | null
  overdue: boolean
  openedAt: string
  lastMovedAt: string
}

export interface ReportFilters {
  siteId?: string
  from?: string
  to?: string
}

/**
 * The dashboard counts. Every number is aggregated by the database under the caller's own policies, so the
 * screen shows what that person may see, not a total shared with everyone else.
 */
export function getDashboard(accessToken: string, tenantId: string): Promise<DashboardSummary> {
  return backendCall<DashboardSummary>(`/v1/dashboard${qs({ tenantId })}`, accessToken)
}

export function getFindingReport(accessToken: string, tenantId: string, filters: ReportFilters = {}): Promise<FindingReportRow[]> {
  return backendCall<FindingReportRow[]>(`/v1/reports/findings${qs({ tenantId, ...filters })}`, accessToken)
}

export function getActionReport(accessToken: string, tenantId: string, filters: ReportFilters = {}): Promise<ActionReportRow[]> {
  return backendCall<ActionReportRow[]>(`/v1/reports/actions${qs({ tenantId, ...filters })}`, accessToken)
}

/**
 * The CSV a report downloads. It comes from the same route the table reads, with the same filters, so the file
 * and the screen can never disagree; the rows are already scoped to the caller by the database.
 */
export async function getReportCsv(
  accessToken: string,
  kind: "findings" | "actions",
  tenantId: string,
  filters: ReportFilters = {},
): Promise<{ blob: Blob; filename: string }> {
  const res = await timedFetch(`${backendBase()}/v1/reports/${kind}.csv${qs({ tenantId, ...filters })}`, {
    headers: { authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  })
  if (!res.ok) {
    await parse(res)
    throw new ApiError(res.status, `request_failed_${res.status}`)
  }
  const disposition = res.headers.get("content-disposition") ?? ""
  const match = /filename="([^"]+)"/.exec(disposition)
  return { blob: await res.blob(), filename: match ? match[1] : `${kind}.csv` }
}
