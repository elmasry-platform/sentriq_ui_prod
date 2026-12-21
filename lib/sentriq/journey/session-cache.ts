import { getMe, getMyTenants, type Me, type TenantChoice } from "./api"

/**
 * The identity and the company list, remembered for the tab's lifetime.
 *
 * The shell reads /v1/me and /v1/me/tenants before it can draw anything, and both cost a round trip to the database
 * through the API function: measured on staging, 589-673 ms and 550-637 ms warm. Every route inside a workspace mounts
 * the shell again, so a person changing screens paid that twice, every time, for facts that do not change while they
 * are signed in.
 *
 * The answer is kept per session (sessionStorage, keyed by the token tail, so a new session cannot read the previous
 * one's) and handed back synchronously for the first paint. The shell still refreshes it in the background, so a role
 * change lands on the next load rather than never.
 */
export interface SessionFacts {
  me: Me
  tenants: TenantChoice[]
  /** When this answer was read, so a screen knows whether it is worth asking again. */
  at?: number
}

/** Facts this stable are refreshed this often, not on every route change. */
const FRESH_MS = 5 * 60 * 1000

/**
 * True when the cached answer is recent enough to trust without a network read.
 *
 * An empty company list is never fresh. It is the one answer that changes underneath a person without them doing
 * anything: an invitation accepted, a suspended company re-enabled. Caching it is what kept a re-enabled workspace
 * shut - the shell painted "no workspace" from the cache on every route change until the five minutes ran out or the
 * person signed in again. A person with no companies simply asks again, which costs one read.
 */
export function sessionFactsAreFresh(facts: SessionFacts | null): boolean {
  if (!facts) return false
  if (facts.tenants.length === 0) return false
  return typeof facts.at === "number" && Date.now() - facts.at < FRESH_MS
}

const KEY = "sentriq.session.facts"

const keyFor = (accessToken: string) => `${KEY}:${accessToken.slice(-16)}`

export function readSessionFacts(accessToken: string): SessionFacts | null {
  if (typeof window === "undefined") return null
  try {
    const raw = window.sessionStorage.getItem(keyFor(accessToken))
    if (!raw) return null
    const parsed = JSON.parse(raw) as SessionFacts
    return parsed && parsed.me ? parsed : null
  } catch {
    return null
  }
}

export function writeSessionFacts(accessToken: string, facts: SessionFacts): void {
  if (typeof window === "undefined") return
  try {
    // Stamped here rather than by the caller: the shell wrote {me, tenants} and left `at` off, so every answer looked
    // stale and the freshness window never opened.
    window.sessionStorage.setItem(keyFor(accessToken), JSON.stringify({ ...facts, at: facts.at ?? Date.now() }))
  } catch {
    // A full or blocked storage is not a reason to fail a sign-in; the next screen simply reads the API again.
  }
}

export function forgetSessionFacts(): void {
  if (typeof window === "undefined") return
  try {
    for (const key of Object.keys(window.sessionStorage)) {
      if (key.startsWith(KEY)) window.sessionStorage.removeItem(key)
    }
  } catch {
    // nothing to clear
  }
}

/** The two reads the shell needs, together. */
export async function loadSessionFacts(accessToken: string): Promise<SessionFacts> {
  const [me, tenants] = await Promise.all([
    getMe(accessToken),
    // An account that belongs to no company is not a failure: the list may be refused, and the platform workspace opens
    // on the persona alone.
    getMyTenants(accessToken).then((page) => page.items ?? []).catch(() => [] as TenantChoice[]),
  ])
  return { me, tenants }
}
