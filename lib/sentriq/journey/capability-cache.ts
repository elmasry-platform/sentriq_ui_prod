import { getMyCapabilities, type CapabilityEnvelopeResponse } from "./api"

/**
 * One capability read per session per company, shared by everything that asks.
 *
 * The envelope costs seconds: it is 44 catalogue keys evaluated against the resolver. The shell asked for it twice on
 * every mount (once after /v1/me, once from the effect that watches the tenant), and every route inside the workspace
 * mounts the shell again, so a screen paid that cost twice before it could paint. The read is per session and per
 * company, not per screen, so it belongs in one place that the screens share.
 *
 * A failed read is never kept: the next screen asks again rather than showing a closed door that was really a timeout.
 */
type Envelope = CapabilityEnvelopeResponse

const cache = new Map<string, Envelope>()
const inflight = new Map<string, Promise<Envelope>>()

/** The key carries the token tail, so a new session cannot read the previous session's answer. */
const keyOf = (accessToken: string, tenantId: string | null) => `${tenantId ?? ""}:${accessToken.slice(-16)}`

export function cachedCapabilities(accessToken: string, tenantId: string | null): Promise<Envelope> {
  const key = keyOf(accessToken, tenantId)
  const cached = cache.get(key)
  if (cached) return Promise.resolve(cached)
  const running = inflight.get(key)
  if (running) return running
  const pending = getMyCapabilities(accessToken, tenantId)
    .then((caps) => {
      cache.set(key, caps)
      inflight.delete(key)
      return caps
    })
    .catch((cause: unknown) => {
      inflight.delete(key)
      throw cause
    })
  inflight.set(key, pending)
  return pending
}

/** Drop every answer, for an explicit retry or a sign-out. */
export function forgetCapabilities(): void {
  cache.clear()
  inflight.clear()
}
