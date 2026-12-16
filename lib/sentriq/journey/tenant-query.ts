/**
 * Where the tenant travels on the journey's backend surface.
 *
 * Every journey call sends `X-Tenant-Id`, and the four routes below also read the
 * tenant from a `tenantId` query parameter (a ParseUUIDPipe on the controller).
 * Without that parameter they answer 400 before the handler runs, which the screen
 * can only show as "could not load". Proven against staging: the same request with
 * `?tenantId=<uuid>` answers 200 and the header alone answers 400.
 */

export const TENANT_QUERY_ROUTES = ["/v1/findings", "/v1/actions", "/v1/inspections", "/v1/forms"] as const

export type TenantQuery = Record<string, string | number | boolean | undefined | null> | undefined

/** True for the routes that read the tenant from the query string. */
export function readsTenantFromQuery(path: string): boolean {
  return TENANT_QUERY_ROUTES.some((route) => path === route || path.startsWith(`${route}/`))
}

/**
 * The query to send: unchanged for routes that read the header, with `tenantId`
 * added for the routes that read the query. A value the caller set itself wins.
 */
export function tenantQuery(path: string, tenantId: string | null | undefined, query: TenantQuery): TenantQuery {
  if (!tenantId || !readsTenantFromQuery(path)) return query
  return { tenantId, ...query }
}
