/**
 * Live action authorization resolvers backed by `/v1/authorize`.
 * The UI queries the same permission keys enforced by DB triggers (`hse.actions.manage`,
 * `hse.actions.close_review`) and fails closed on errors; the database (`private.guard_action_update`)
 * still remains the final authority.
 */

export type AuthorizeFn = (
  accessToken: string,
  tenantId: string,
  permissionKey: string,
  action: string,
  siteId?: string,
) => Promise<boolean>

/** Resolve whether the caller holds `hse.actions.manage` (`write`) per siteId, fail-closed on error. */
export async function resolveActionCreateAccess(
  auth: AuthorizeFn,
  accessToken: string,
  tenantId: string,
  siteIds: Iterable<string>,
): Promise<Record<string, boolean>> {
  const uniqueSites = Array.from(new Set(Array.from(siteIds).filter((id): id is string => Boolean(id))))
  if (!accessToken || !tenantId || uniqueSites.length === 0) return {}
  const entries = await Promise.all(
    uniqueSites.map(async (siteId) => {
      try {
        const allowed = await auth(accessToken, tenantId, "hse.actions.manage", "write", siteId)
        return [siteId, Boolean(allowed)] as const
      } catch {
        return [siteId, false] as const
      }
    }),
  )
  return Object.fromEntries(entries)
}

/** Resolve whether the caller may close or return a `closure_requested` action (`close_review` or `manage`). */
export async function resolveActionCloseAccess(
  auth: AuthorizeFn,
  accessToken: string,
  tenantId: string,
  siteId?: string | null,
): Promise<boolean> {
  if (!accessToken || !tenantId) return false
  const scopedSite = siteId || undefined
  try {
    if (await auth(accessToken, tenantId, "hse.actions.close_review", "write", scopedSite)) {
      return true
    }
  } catch {
    return false
  }
  try {
    return Boolean(await auth(accessToken, tenantId, "hse.actions.manage", "write", scopedSite))
  } catch {
    return false
  }
}

/**
 * Resolve whether the caller may work an action they are assigned. `private.guard_action_update` requires
 * BOTH the assignee membership match and `hse.actions.update_assigned` at the action's site, so ownership
 * alone is not enough: without this check the screen offers Start and Request closure to an owner the
 * database then refuses with `action_transition_not_permitted`.
 */
export async function resolveActionWorkAccess(
  auth: AuthorizeFn,
  accessToken: string,
  tenantId: string,
  siteId?: string | null,
): Promise<boolean> {
  if (!accessToken || !tenantId) return false
  try {
    return Boolean(await auth(accessToken, tenantId, "hse.actions.update_assigned", "write", siteId || undefined))
  } catch {
    return false
  }
}

/**
 * Resolve whether the caller may manage an action at its site: reassign it or change its due dates.
 * `private.guard_action_update` lets a manager change any field; the assignee may only move the status,
 * so the assignment editor is shown from this answer, not from ownership.
 */
export async function resolveActionManageAccess(
  auth: AuthorizeFn,
  accessToken: string,
  tenantId: string,
  siteId?: string | null,
): Promise<boolean> {
  if (!accessToken || !tenantId) return false
  try {
    return Boolean(await auth(accessToken, tenantId, "hse.actions.manage", "write", siteId || undefined))
  } catch {
    return false
  }
}

/** Working an action is the owner's job, matched by user ID when membership ID is unavailable. */
export function mayWorkAction(ownerId: string | null | undefined, userId: string | null | undefined): boolean {
  return Boolean(ownerId) && Boolean(userId) && ownerId === userId
}

/** Prefer membership-scoped owner match (`ownerMembershipId === membershipId`), falling back to `userId`. */
export function mayWorkActionByOwner(
  ownerMembershipId: string | null | undefined,
  membershipId: string | null | undefined,
  ownerId: string | null | undefined,
  userId: string | null | undefined,
): boolean {
  if (membershipId && ownerMembershipId) {
    return ownerMembershipId === membershipId
  }
  return mayWorkAction(ownerId, userId)
}
