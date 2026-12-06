import type { PortalRole } from "./identity"

/**
 * Who may do what with a corrective action, read from the caller's own profile rather than guessed.
 * The database still decides: private.guard_action_update refuses anything these helpers would let through.
 * These only keep a button off a screen where the call would be refused.
 */

/** Creating an action is the reviewer's job: the company superadmin assigns the work. */
export function mayCreateAction(role: PortalRole): boolean {
  return role === "superadmin"
}

/** Closing an action after review is the reviewer's job, never the owner's own sign-off. */
export function mayCloseAction(role: PortalRole): boolean {
  return role === "superadmin"
}

/** Working an action is the owner's job, whatever their level in the company. */
export function mayWorkAction(ownerId: string | null | undefined, userId: string | null | undefined): boolean {
  return Boolean(ownerId) && Boolean(userId) && ownerId === userId
}
