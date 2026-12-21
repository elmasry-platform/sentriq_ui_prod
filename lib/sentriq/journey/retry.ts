/**
 * When a journey call may be sent again.
 *
 * A 502/503/504 is the API giving up on a slow or busy call, not an answer about the record: the staging list reads
 * spend seconds inside row-level security, so a page load that fires several calls at once can see one of them time
 * out while the others succeed. One retry on the same GET clears it.
 *
 * Only GET is retried. A POST or a PUT may already have been applied, and sending it twice would apply it twice.
 */
export const RETRY_STATUSES: readonly number[] = [502, 503, 504]

/** Short pause before the retry: long enough for a busy backend to free a slot, short enough not to feel stuck. */
export const RETRY_DELAY_MS = 400

/** True when this attempt should be repeated: a GET, its first attempt only, and a transient status. */
export function shouldRetry(method: string, status: number, attempt: number): boolean {
  return method === "GET" && attempt === 0 && RETRY_STATUSES.includes(status)
}
