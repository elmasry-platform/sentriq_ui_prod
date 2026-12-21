/**
 * The journey's navigation tree, exactly as SPEC §3 lists it.
 *
 * Navigation is derived from the URL prefix: /platform* is the platform
 * workspace, /company* the company workspace, everything else the HSE
 * workspace. Badges are counts the shell fills in from data it already holds;
 * a badge key with no count renders nothing.
 */

import type { CAPABILITY } from "./capabilities"

export type Workspace = "platform" | "company" | "hse"

export interface NavItem {
  /** English label; Arabic comes from the copy catalogue. */
  label: string
  route: string
  /**
   * The capability a person must hold for this item to be offered. A screen the server will refuse is not put in
   * front of them: Module Availability is read behind core.entitlements.read, and a company_admin without it used to
   * get a nav entry whose only outcome was "Module availability could not load".
   */
  requires?: keyof typeof CAPABILITY
  /** Which live count the item badges, when it has one. */
  badge?: "companies" | "operators" | "pendingInvitations" | "sites" | "orgUnits"
  /** Planned modules carry a static chip instead of a count. */
  chip?: string
}

export interface NavGroup {
  /** English group heading; the platform group also carries the boundary note. */
  title: string
  items: NavItem[]
}

export const WORKSPACE_GROUPS: Readonly<Record<Workspace, readonly NavGroup[]>> = {
  platform: [
    {
      title: "SaaS Platform Governance",
      items: [
        { label: "Platform Overview", route: "/platform/overview" },
        { label: "Companies", route: "/platform/companies", badge: "companies" },
        { label: "Platform Operators", route: "/platform/operators", badge: "operators" },
        { label: "Platform Invitations", route: "/platform/invitations", badge: "pendingInvitations" },
        { label: "Platform Access", route: "/platform/access" },
        { label: "Audit Trail", route: "/platform/audit" },
      ],
    },
  ],
  company: [
    {
      title: "Company Control",
      items: [{ label: "Company Home", route: "/company/home" }],
    },
    {
      title: "Operational Structure",
      items: [
        { label: "Sites", route: "/company/sites", badge: "sites" },
        { label: "Organizational Units", route: "/company/org-units", badge: "orgUnits" },
        { label: "People", route: "/company/people" },
        { label: "Engagements", route: "/company/engagements" },
      ],
    },
    {
      title: "Company Governance",
      items: [
        { label: "Company Access", route: "/company/access" },
        { label: "Module Availability", route: "/company/entitlements", requires: "viewCompanyEntitlements" },
      ],
    },
  ],
  hse: [
    {
      title: "Operations",
      items: [
        { label: "HSE Overview", route: "/hse/overview" },
        { label: "Forms Library", route: "/hse/library" },
        { label: "Company Forms", route: "/hse/forms" },
        { label: "Inspections", route: "/hse/inspections" },
        { label: "Findings", route: "/hse/findings" },
        { label: "Corrective Actions", route: "/hse/actions" },
        { label: "Reports", route: "/hse/reports" },
      ],
    },
    {
      title: "Future Phases",
      items: [
        { label: "Hazards & Risk", route: "/hse/hazards-risk", chip: "Planned" },
        { label: "Incident Management", route: "/hse/incidents", chip: "Planned" },
      ],
    },
  ],
}

/**
 * The groups a caller can actually act on. An item whose capability they do not hold is not offered: the screen
 * behind it answers capability_denied, so an entry that can only end in a refusal is worse than no entry.
 * A caller that holds nothing sees only the items with no requirement, which is the platform and structure lists.
 */
export function visibleGroups(
  workspace: Workspace,
  allows: (key: keyof typeof CAPABILITY) => boolean,
): NavGroup[] {
  return WORKSPACE_GROUPS[workspace].map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.requires || allows(item.requires)),
  }))
}

/** The platform sidebar's static boundary note (SPEC §3). */
export const TENANT_BOUNDARY_NOTE = "Tenant Context Boundary"

export const WORKSPACE_LABELS: Readonly<Record<Workspace, string>> = {
  platform: "Platform",
  company: "Company",
  hse: "HSE",
}

/** The workspace a URL belongs to. HSE is the fallback, exactly as the prototype derives it. */
export function workspaceForPath(pathname: string): Workspace {
  if (pathname === "/platform" || pathname.startsWith("/platform/")) return "platform"
  if (pathname === "/company" || pathname.startsWith("/company/")) return "company"
  return "hse"
}

/** Which workspace entry a persona may enter. Platform and company are guarded; HSE is open to every persona. */
export function mayEnterWorkspace(workspace: Workspace, entry: { platform: boolean; company: boolean }): boolean {
  if (workspace === "platform") return entry.platform
  if (workspace === "company") return entry.company
  return true
}

/** Where a guarded workspace sends someone who may not enter it. */
export const WORKSPACE_FALLBACK = "/company/home"

/** The route a workspace lands on, for the switcher and for a bare workspace path. */
export const WORKSPACE_HOME: Readonly<Record<Workspace, string>> = {
  platform: "/platform/overview",
  company: "/company/home",
  hse: "/hse/overview",
}
