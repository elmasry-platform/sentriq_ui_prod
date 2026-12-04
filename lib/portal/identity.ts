"use client"

import { rpc, select, ApiError } from "./api.ts"
import { bestMembership, LEVEL_ROLE } from "./membership-rank.ts"

export type PortalRole = "owner" | "subowner" | "superadmin" | "admin" | "employee"

export interface ActiveCompanyMembership {
  tenantId: string
  membershipId: string
  role: PortalRole
  membershipLevel: string
  displayName: string | null
}

export interface PortalIdentity {
  role: PortalRole
  operatorRole?: string
  tenantId?: string
  tenantIds: string[]
  membershipId?: string
  membershipLevel?: string
  membershipStatus?: string
  displayName?: string | null
  memberships?: ActiveCompanyMembership[]
}

interface OperatorRow { user_id: string; operator_role: string; active: boolean }
interface MembershipRow { id: string; membershipId: string; workspaceId: string; role: string; status: string; displayName?: string | null }

/** The platform area this account may open, or null when it is not an active platform operator. */
export function operatorAreaRole(identity: PortalIdentity): "owner" | "subowner" | null {
  return identity.operatorRole === "owner" || identity.operatorRole === "subowner" ? identity.operatorRole : null
}

/**
 * Whether this account may open an area that expects one of `expect`.
 * A person can be a platform operator and a company member at the same time: they get the
 * company surfaces (role) and keep their platform area (operator role), so both are allowed.
 */
export function canOpenArea(identity: PortalIdentity, expect: PortalRole | PortalRole[]): boolean {
  const wanted = ([] as PortalRole[]).concat(expect)
  const area = operatorAreaRole(identity)
  return wanted.includes(identity.role) || (area !== null && wanted.includes(area))
}

/** Injected so the resolution can be tested without the network. The app uses the real audited calls. */
export interface IdentityDeps {
  rpc: <T>(fn: string, args: Record<string, unknown>, accessToken: string) => Promise<T>
  select: <T>(resource: string, query: Record<string, string>, accessToken: string) => Promise<T>
}
const liveDeps: IdentityDeps = { rpc, select }

/** The operator row found for this account, "inactive" when the roster answered but holds no active row, null when the roster is closed to them. */
type OperatorState = { operatorRole: string } | "inactive" | null

async function readOperator(deps: IdentityDeps, accessToken: string, userId: string): Promise<OperatorState> {
  try {
    const res = await deps.rpc<{ rows?: OperatorRow[] } | OperatorRow[]>("platform_operator_roster", { p_limit: 100 }, accessToken)
    const roster = Array.isArray(res) ? res : res.rows ?? []
    const mine = roster.find((r) => r.user_id === userId && r.active)
    return mine ? { operatorRole: mine.operator_role } : "inactive"
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 403) throw error
    return null
  }
}

/** The company side of the identity: the best active membership, or the suspended / none state. */
async function readCompany(deps: IdentityDeps, accessToken: string, userId: string, preferredTenantId?: string): Promise<Omit<PortalIdentity, "operatorRole">> {
  const memberships = await deps.select<MembershipRow[]>("v_memberships", {
    id: `eq.${userId}`,
    select: "id,membershipId,workspaceId,role,status,displayName",
  }, accessToken)
  const active = memberships.filter((m) => m.status === "active")
  if (active.length === 0) {
    const suspended = memberships.find((m) => m.status === "suspended")
    if (suspended) return { role: "employee", tenantId: suspended.workspaceId, tenantIds: [], membershipStatus: "suspended", displayName: suspended.displayName ?? null }
    return { role: "employee", tenantIds: [], membershipStatus: "none" }
  }
  const byWorkspace = new Map<string, MembershipRow[]>()
  for (const m of active) {
    const group = byWorkspace.get(m.workspaceId)
    if (group) group.push(m)
    else byWorkspace.set(m.workspaceId, [m])
  }
  const companyMemberships: ActiveCompanyMembership[] = []
  for (const [workspaceId, group] of byWorkspace.entries()) {
    const top = bestMembership(group)!
    companyMemberships.push({
      tenantId: workspaceId,
      membershipId: top.membershipId,
      role: LEVEL_ROLE[top.role] ?? "employee",
      membershipLevel: top.role,
      displayName: top.displayName ?? null,
    })
  }
  const preferredGroup = preferredTenantId ? byWorkspace.get(preferredTenantId) : undefined
  const chosen = (preferredGroup ? bestMembership(preferredGroup) : undefined) ?? bestMembership(active)!
  return {
    role: LEVEL_ROLE[chosen.role] ?? "employee",
    tenantId: chosen.workspaceId,
    tenantIds: companyMemberships.map((m) => m.tenantId),
    membershipId: chosen.membershipId,
    membershipLevel: chosen.role,
    membershipStatus: chosen.status,
    displayName: chosen.displayName ?? null,
    memberships: companyMemberships,
  }
}

/**
 * Resolve the signed-in user's portal identity using only audited API calls:
 * platform operators are discovered through api.platform_operator_roster,
 * company members through api.v_memberships (RLS-scoped to the caller).
 *
 * An account that is both an active platform operator and an active company member resolves to
 * the company role with its tenant, and keeps operatorRole so the platform area stays reachable.
 * An operator with no active membership is unchanged (platform area only), and so is a plain member.
 */
export async function resolveIdentity(accessToken: string, userId: string, preferredTenantId?: string, deps: IdentityDeps = liveDeps): Promise<PortalIdentity> {
  const operator = await readOperator(deps, accessToken, userId)
  // An inactive operator row is "no access": it does not open company surfaces.
  if (operator === "inactive") return { role: "employee", operatorRole: "inactive", tenantIds: [] }

  let company: Omit<PortalIdentity, "operatorRole"> | null = null
  try {
    company = await readCompany(deps, accessToken, userId, preferredTenantId)
  } catch (error) {
    // An operator keeps its platform area even if the membership read fails.
    if (!operator) throw error
  }

  if (operator) {
    if (company && company.membershipStatus === "active") return { ...company, operatorRole: operator.operatorRole }
    return { role: operator.operatorRole === "owner" ? "owner" : "subowner", operatorRole: operator.operatorRole, tenantIds: [] }
  }
  return company ?? { role: "employee", tenantIds: [], membershipStatus: "none" }
}
