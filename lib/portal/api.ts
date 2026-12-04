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
