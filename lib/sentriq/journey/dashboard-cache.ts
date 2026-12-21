import { getCompanyHomeDashboard, type CompanyHomeDashboard, type JourneyCallOptions } from "./api"

/**
 * The company dashboard, shared by the shell and by the screens that need it.
 *
 * The shell reads it once for the company date and /company/home and /company/sites read it again for their own data, so
 * those screens paid for the same payload twice (measured on staging: 1046 ms and 895 ms on one load of /company/home).
 * One in-flight call and a short freshness window collapse that to a single request.
 */
const TTL_MS = 60 * 1000
const cache = new Map<string, { at: number; value: CompanyHomeDashboard }>()
const inflight = new Map<string, Promise<CompanyHomeDashboard>>()

const keyOf = (options: JourneyCallOptions) => `${options.tenantId ?? ""}:${(options.accessToken ?? "").slice(-16)}`

export function cachedCompanyHomeDashboard(options: JourneyCallOptions): Promise<CompanyHomeDashboard> {
  const key = keyOf(options)
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < TTL_MS) return Promise.resolve(hit.value)
  const running = inflight.get(key)
  if (running) return running
  const pending = getCompanyHomeDashboard(options)
    .then((value) => {
      cache.set(key, { at: Date.now(), value })
      inflight.delete(key)
      return value
    })
    .catch((cause: unknown) => {
      inflight.delete(key)
      throw cause
    })
  inflight.set(key, pending)
  return pending
}
