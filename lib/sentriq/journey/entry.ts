/**
 * Who may enter which workspace when the person belongs to no company.
 *
 * The platform personas administer the tenant portfolio and are deliberately not members of any
 * company, so GET /v1/me answers `platformRole` with no `companyId` and GET /v1/me/tenants answers
 * nothing. The shell used to read that as "no workspace" and stop, which left the person who runs
 * the platform with no way in.
 */

/** The two platform personas, as GET /v1/me reports them. */
export type PlatformRole = "platform_owner" | "platform_subowner"

export interface Identity {
  platformRole?: string | null
}

/** True for an active platform operator, whatever company they do or do not belong to. */
export function isPlatformOperator(identity: Identity | null | undefined): boolean {
  return identity?.platformRole === "platform_owner" || identity?.platformRole === "platform_subowner"
}

/**
 * The workspace a signed-in person enters when no company membership gives them one, or null when
 * there is genuinely nowhere to send them and the shell should say so instead of guessing.
 */
export function workspaceWithoutCompany(identity: Identity | null | undefined): string | null {
  return isPlatformOperator(identity) ? "/platform/overview" : null
}

/**
 * The tenant a capability read is scoped to, per workspace.
 *
 * The platform workspace asks without one. A platform operator holds no company membership, so
 * GET /v1/me/capabilities?tenantId=<company> can only answer capability_denied for them, and the shell
 * rendered that as "This company is not open to your account" on every platform screen - the console
 * was unreachable for the one person who runs it. Without a tenant the same read goes to
 * GET /v1/me/platform-capabilities, which is the platform capability the backend already answers.
 *
 * Everyone else keeps the company-scoped read on every workspace, including a non-operator who opens
 * a platform route: they are refused exactly as before, with the same message.
 */
export function capabilityTenantFor(
  workspace: "platform" | "company" | "hse",
  identity: Identity | null | undefined,
  companyTenantId: string | null,
): string | null {
  return workspace === "platform" && isPlatformOperator(identity) ? null : companyTenantId
}
