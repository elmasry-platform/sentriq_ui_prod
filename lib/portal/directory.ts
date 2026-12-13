/**
 * Names for the ids the read routes return.
 *
 * The inspections read carries `siteId` and `inspectorMembershipId`, never a name, and
 * GET /v1/sites is the only place a site name comes from. Both reads are best effort: when
 * one answers with nothing, every helper here falls back to the id, so a screen degrades to
 * exactly what it showed before names existed instead of going blank.
 */

export interface DirectorySite {
  id: string
  name: string
  code?: string | null
  status?: string | null
}

/**
 * The company roster with the signed-in user marked. A company whose only member is the
 * caller still has a member, so the roster keeps that row and flags it instead of dropping
 * it and reporting an empty company.
 */
export function rosterRows<T extends { id: string }>(members: readonly T[] | null | undefined, selfUserId: string): (T & { isSelf: boolean })[] {
  if (!Array.isArray(members)) return []
  return members.map((member) => ({ ...member, isSelf: member.id === selfUserId }))
}

/** A row of the members directory the People & access screen already reads (api.v_memberships). */
export interface DirectoryMember {
  id?: string | null
  membershipId?: string | null
  displayName?: string | null
}

function clean(value: unknown): string {
  return typeof value === "string" ? value.trim() : ""
}

/** id -> name, only for sites that actually carry a name. */
export function siteNameMap(sites: readonly DirectorySite[] | null | undefined): Map<string, string> {
  const map = new Map<string, string>()
  for (const site of sites ?? []) {
    const id = clean(site?.id)
    const name = clean(site?.name)
    if (id && name) map.set(id, name)
  }
  return map
}

/** The site's name, or its id when no name is known, or an em dash when there is no id either. */
export function siteLabel(names: Map<string, string>, id: string | null | undefined): string {
  const key = clean(id)
  if (!key) return "—"
  return names.get(key) ?? key
}

/** The site picker's options: named sites when the route answered, the capability ids when it did not. */
export function siteOptions(
  sites: readonly DirectorySite[] | null | undefined,
  fallbackIds: readonly string[] = [],
): Array<{ id: string; label: string }> {
  const named = (sites ?? [])
    .map((site) => ({ id: clean(site?.id), label: clean(site?.name) || clean(site?.id) }))
    .filter((option) => option.id !== "")
  if (named.length > 0) return named
  return (fallbackIds ?? []).map((id) => ({ id: clean(id), label: clean(id) })).filter((option) => option.id !== "")
}

/**
 * A person's name, keyed by membership id (what an inspection carries) and by user id (what a
 * finding or review can carry), so either resolves without the caller knowing which it holds.
 */
export function memberNameMap(members: readonly DirectoryMember[] | null | undefined): Map<string, string> {
  const map = new Map<string, string>()
  for (const member of members ?? []) {
    const name = clean(member?.displayName)
    if (!name) continue
    const membershipId = clean(member?.membershipId)
    const userId = clean(member?.id)
    if (membershipId) map.set(membershipId, name)
    if (userId) map.set(userId, name)
  }
  return map
}

/** The person's name, or the id when the directory has no name for it, or an em dash. */
export function memberLabel(names: Map<string, string>, id: string | null | undefined): string {
  const key = clean(id)
  if (!key) return "—"
  return names.get(key) ?? key
}
