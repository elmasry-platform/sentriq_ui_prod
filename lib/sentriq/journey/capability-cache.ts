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

/**
 * The envelope is the most expensive call in the product: 44 catalogue keys against the resolver, measured at 3.7 to
 * 7.5 s on staging. Kept in memory only, every full page load paid it again, and a person reloading a screen paid more
 * than the screen itself cost. It is persisted per session and per company with a five-minute window.
 */
const STORAGE_PREFIX = "sentriq.caps"
const FRESH_MS = 5 * 60 * 1000

const storageKey = (key: string) => `${STORAGE_PREFIX}:${key}`

function readStored(key: string): Envelope | null {
  if (typeof window === "undefined") return null
  try {
    const raw = window.sessionStorage.getItem(storageKey(key))
    if (!raw) return null
    const parsed = JSON.parse(raw) as { at?: number; caps?: Envelope }
    if (!parsed || typeof parsed.at !== "number" || !parsed.caps) return null
    if (Date.now() - parsed.at >= FRESH_MS) return null
    return parsed.caps
  } catch {
    return null
  }
}

function writeStored(key: string, caps: Envelope): void {
  if (typeof window === "undefined") return
  try {
    window.sessionStorage.setItem(storageKey(key), JSON.stringify({ at: Date.now(), caps }))
  } catch {
    // A full or blocked storage only costs the next screen a network read.
  }
}

/** The key carries the token tail, so a new session cannot read the previous session's answer. */
const keyOf = (accessToken: string, tenantId: string | null) => `${tenantId ?? ""}:${accessToken.slice(-16)}`

export function cachedCapabilities(accessToken: string, tenantId: string | null): Promise<Envelope> {
  const key = keyOf(accessToken, tenantId)
  const cached = cache.get(key)
  if (cached) return Promise.resolve(cached)
  const stored = readStored(key)
  if (stored) {
    cache.set(key, stored)
    return Promise.resolve(stored)
  }
  const running = inflight.get(key)
  if (running) return running
  const pending = getMyCapabilities(accessToken, tenantId)
    .then((caps) => {
      cache.set(key, caps)
      writeStored(key, caps)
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
  if (typeof window === "undefined") return
  try {
    for (const key of Object.keys(window.sessionStorage)) {
      if (key.startsWith(STORAGE_PREFIX)) window.sessionStorage.removeItem(key)
    }
  } catch {
    // nothing to clear
  }
}
