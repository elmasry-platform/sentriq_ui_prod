
// One place for how the UI talks to the server. Source: Backend's dry-build notes on F30 (not checked against the DB). Pure functions, no network.
// Nothing here is called by the mock screens yet. A real adapter must use these.

/** Server limits: photoRefs is a string[] of at most 10. questionId and description are optional on the server. */
export const SERVER_FINDING_MAX_PHOTO_REFS = 10

/** Server reasons come as lowercase DB names, or as the Postgres code (P0409, 23514, 55P03). The UI also has older uppercase local names.
 *  This maps both to the one name the UI uses. Unknown names pass through unchanged. */
const CODE_ALIASES: Record<string, string> = {
  stale_revision: "STALE_REVISION", not_editable: "NOT_EDITABLE", not_found: "NOT_FOUND", reply_required: "REPLY_REQUIRED",
  client_id_payload_mismatch: "CLIENT_ID_PAYLOAD_MISMATCH", access_revoked: "ACCESS_REVOKED", forbidden: "FORBIDDEN", template_retired: "TEMPLATE_RETIRED",
  inspection_revision_conflict: "inspection_revision_conflict", P0409: "revision_conflict", "55P03": "form_locked_try_again", busy_retry: "busy_retry",
}
export const normalizeServerCode = (code: string | undefined): string => (code ? CODE_ALIASES[code] ?? CODE_ALIASES[code.toLowerCase()] ?? code : "UNKNOWN")

/** 413 payload_too_large is a stop (blocked): the batch is too big, send fewer ops. 502 database_error retries a few times, then stops with a "server problem" message.
 *  Any other named code that is not known stops after UNKNOWN_CODE_MAX_ATTEMPTS tries (never retried forever). No code at all means no network: stays queued. */
export const UNKNOWN_CODE_MAX_ATTEMPTS = 3
/** Do not retry: P0409 (revision conflict) and 23514 (check violation). */
export const NO_RETRY_CODES = ["payload_too_large", "revision_conflict", "inspection_revision_conflict", "STALE_REVISION", "23514", "validation_failed"]
/** Retry once or twice, then keep the entry queued: 55P03 (form_locked_try_again) and HTTP 503 busy_retry (Retry-After 1). */
export const RETRY_CODES = ["form_locked_try_again", "busy_retry", "database_error", "database_timeout"]
export const MAX_AUTO_RETRIES = 2
export const DEFAULT_RETRY_AFTER_SECONDS = 1
export const isRetryable = (code: string | undefined) => RETRY_CODES.includes(normalizeServerCode(code))

/** An HTTP answer to a code. 503 with busy_retry is "try again"; the wait is Retry-After seconds (default 1, at most 60 s: ONE rule, header 60 gives 60000 ms; sync_log_cap_reached sends 60). */
export function codeFromHttp(status: number, body: { code?: string; reason?: string } | undefined): string {
  if (status === 503) return "busy_retry"
  if (status === 413) return "payload_too_large"
  if (status === 429) return normalizeServerCode(body?.code ?? body?.reason) === "UNKNOWN" ? "rate_limited" : normalizeServerCode(body?.code ?? body?.reason)
  if (status === 504) return "database_timeout" // Backend 3 s DB timeout: outcome UNKNOWN. Reads and sync may be sent again unchanged; other writes: re-read first. Never a plain failure.
  if (status === 408) return "busy_retry" // timeout: wait and try again, never blocked
  if (status === 502 || status >= 500) return "database_error" // any other 5xx: wait and try again, never blocked
  const raw = body?.code ?? body?.reason
  if (!raw) {
    if (status === 403) return "FORBIDDEN"
    if (status === 404) return "NOT_FOUND"
    if (status === 400) return "validation_failed"
  }
  return normalizeServerCode(raw)
}
export const retryAfterMs = (header: string | null | undefined): number => { const n = Number(header); return (Number.isFinite(n) && n > 0 ? Math.min(n, 60) : DEFAULT_RETRY_AFTER_SECONDS) * 1000 }

/** The server has no reopen function. The UI must never send a reopen op. Reopen in the screens is the local mock only. */
export const SERVER_HAS_REOPEN = false
/** 062 api.inspection_resubmit(uuid, integer, text) is not on TEST yet. Until it is, a resubmit stays queued, nothing is sent. */
export const SERVER_HAS_RESUBMIT = false

/** 429 (incl. sync_log_cap_reached), 503 busy_retry and 502 database_error WAIT: they never count toward the stuck-after-N rule. */
export const WAIT_CODES = ["sync_log_cap_reached", "rate_limited", "busy_retry", "form_locked_try_again", "database_error", "database_timeout"]
export const isWaitCode = (code: string | undefined) => WAIT_CODES.includes(normalizeServerCode(code))
/** An unknown named code stops after UNKNOWN_CODE_MAX_ATTEMPTS tries; a wait code never does. */
export const countsAsStuck = (code: string, attemptsIncludingThis: number): boolean => code !== "UNKNOWN" && !isWaitCode(code) && attemptsIncludingThis >= UNKNOWN_CODE_MAX_ATTEMPTS
