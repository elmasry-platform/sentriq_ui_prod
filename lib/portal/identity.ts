"use client"

import { rpc, select, ApiError } from "./api"
import { bestMembership, LEVEL_ROLE } from "./membership-rank"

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

/**
 * Resolve the signed-in user's portal identity using only audited API calls:
 * platform operators are discovered through api.platform_operator_roster,
 * company members through api.v_memberships (RLS-scoped to the caller).
 */
export async function resolveIdentity(accessToken: string, userId: string, preferredTenantId?: string): Promise<PortalIdentity> {
  try {
    const res = await rpc<{ rows?: OperatorRow[] } | OperatorRow[]>("platform_operator_roster", { p_limit: 100 }, accessToken)
    const roster = Array.isArray(res) ? res : res.rows ?? []
    const mine = roster.find((r) => r.user_id === userId && r.active)
    if (mine) {
      return {
        role: mine.operator_role === "owner" ? "owner" : "subowner",
        operatorRole: mine.operator_role,
        tenantIds: [],
      }
    }
    // An operator row that is inactive falls through to "no access" below.
    return { role: "employee", operatorRole: "inactive", tenantIds: [] }
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 403) throw error
  }

  const memberships = await select<MembershipRow[]>("v_memberships", {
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
