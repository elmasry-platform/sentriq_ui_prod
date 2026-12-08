/**
 * The New inspection panel only offers published templates.
 *
 * GET /v1/forms accepts tenantId, limit and offset and nothing else: the backend whitelists those
 * fields and rejects any other query key with 400 ("property status should not exist"). Asking it for
 * `status=published` made the panel show the generic validation error and "No published forms are
 * available yet" even when the company had published forms. So the request carries no status and the
 * page keeps the published rows itself.
 */
export const PUBLISHED_FORMS_LIMIT = "200"

export type PublishedFormsQuery = { tenantId: string; limit: string }

/** Query for GET /v1/forms that the backend accepts. Never add a status filter here. */
export function publishedFormsQuery(tenantId: string): PublishedFormsQuery {
  return { tenantId, limit: PUBLISHED_FORMS_LIMIT }
}

/** Keep only rows the backend reports as published. Unknown or missing status is dropped. */
export function publishedFormsOnly<T extends { status?: string }>(rows: T[]): T[] {
  return rows.filter((row) => row.status === "published")
}
