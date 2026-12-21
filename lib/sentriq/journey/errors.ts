"use client"

import { useCallback } from "react"

import { refusalText, type RefusalLang } from "./error-text"
import { journeyText, useJourneyLang, type JourneyLang } from "./i18n"

export { isAmbiguous, isNotFound, refusalText } from "./error-text"

/**
 * The words a refused write shows, in the page's language.
 *
 * The rule lives in ./error-text so it can be tested without a renderer; this hook
 * only supplies the page's language and the approved Arabic catalogue for the
 * failures that never reached the server.
 */
export function journeyErrorText(lang: JourneyLang, cause: unknown, fallbackEn: string): string {
  return refusalText(lang as RefusalLang, cause, fallbackEn, (en) => journeyText(lang, en))
}

export function useJourneyErrorText(): (cause: unknown, fallbackEn: string) => string {
  const lang = useJourneyLang()
  return useCallback((cause: unknown, fallbackEn: string) => journeyErrorText(lang, cause, fallbackEn), [lang])
}
