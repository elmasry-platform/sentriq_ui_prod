/**
 * What a refused call says to the person who pressed the button.
 *
 * The backend answers every refusal with a code, an HTTP status, an English
 * sentence and its Arabic twin, and the two families that matter on the platform
 * writes are four 404s ("no such record") and four 409s ("that name matches more
 * than one record, address it by id"). Those are eight different instructions, so
 * the server's own sentence is what gets shown: one generic "the save failed"
 * would hide the only thing the operator can act on.
 *
 * Kept free of React and of the API module so the rule can be tested directly.
 */

export interface Refusal {
  status: number
  code: string
  message: string
  messageAr: string | null
}

export type RefusalLang = "en" | "ar"

function asRefusal(cause: unknown): Refusal | null {
  if (typeof cause !== "object" || cause === null) return null
  const c = cause as Partial<Refusal> & { name?: unknown }
  if (c.name !== "JourneyApiError") return null
  if (typeof c.code !== "string" || typeof c.message !== "string") return null
  return { status: typeof c.status === "number" ? c.status : 0, code: c.code, message: c.message, messageAr: typeof c.messageAr === "string" ? c.messageAr : null }
}

/** True when the refusal means "that record is not there". */
export function isNotFound(cause: unknown): boolean {
  const r = asRefusal(cause)
  return r !== null && r.status === 404
}

/** True when the refusal means "more than one record matches, address it by id". */
export function isAmbiguous(cause: unknown): boolean {
  const r = asRefusal(cause)
  return r !== null && r.status === 409 && r.code.startsWith("ambiguous_")
}

/**
 * The sentence to render. Arabic prefers the server's Arabic; an Arabic screen with
 * no Arabic from the server shows the English sentence rather than nothing, which is
 * visible in review instead of silently shipping one language.
 */
export function refusalText(lang: RefusalLang, cause: unknown, fallbackEn: string, arabicOf: (en: string) => string): string {
  const r = asRefusal(cause)
  if (r) {
    if (lang === "ar" && r.messageAr) return r.messageAr
    if (r.message) return r.message
  }
  return lang === "ar" ? arabicOf(fallbackEn) : fallbackEn
}
