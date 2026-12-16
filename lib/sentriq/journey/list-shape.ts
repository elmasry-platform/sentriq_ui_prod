/**
 * List shapes on the journey's backend surface.
 *
 * CONTRACT.md says every list answers `{items, nextCursor}`. The four registers that
 * came over from the portal (findings, actions, inspections, forms) answer a bare
 * array on staging instead, so a screen that reads `page.items` renders an empty
 * register even though the request succeeded with rows. Normalise once, here, and let
 * the screens keep reading one shape.
 */

export interface PageLike<T> {
  items: T[]
  nextCursor: string | null
}

export function asPage<T>(payload: PageLike<T> | T[] | null | undefined): PageLike<T> {
  if (Array.isArray(payload)) return { items: payload, nextCursor: null }
  if (!payload) return { items: [], nextCursor: null }
  return { items: Array.isArray(payload.items) ? payload.items : [], nextCursor: payload.nextCursor ?? null }
}
