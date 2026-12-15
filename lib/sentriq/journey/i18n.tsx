"use client"

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react"

import { COPY_AR } from "../copy-ar"
import { applyLanguage, storedLanguage, type SiteLanguage } from "../language"

/**
 * Language for the new journey's screens.
 *
 * The prototype calls `t('English', 'العربية')` inline. Here the Arabic is never
 * typed at the call site: it comes from lib/sentriq/copy-ar.ts, generated from
 * docs/spec/COPY.md, so a screen cannot drift from the approved copy. A string
 * the catalogue does not carry renders in English rather than blank, which is
 * visible in review instead of silently shipping one language.
 */
export type JourneyLang = SiteLanguage

const COPY_AR_LOOKUP: Readonly<Record<string, string>> = COPY_AR

export function journeyText(lang: JourneyLang, en: string): string {
  if (lang === "en") return en
  return COPY_AR_LOOKUP[en] ?? en
}

const LangContext = createContext<JourneyLang>("en")

export function JourneyLangProvider({ lang, children }: { lang: JourneyLang; children: ReactNode }) {
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>
}

export function useJourneyLang(): JourneyLang {
  return useContext(LangContext)
}

/** Translate one English string into the page language. */
export function useJourneyT(): (en: string) => string {
  const lang = useJourneyLang()
  return useCallback((en: string) => journeyText(lang, en), [lang])
}

/**
 * The stored language choice, kept in step with <html lang> and <html dir>.
 * The same key the rest of the app uses, so a reviewer switching language in the
 * journey keeps it everywhere.
 */
export function useJourneyLanguage(): [JourneyLang, (next: JourneyLang) => void] {
  const [lang, setLang] = useState<JourneyLang>("en")

  useEffect(() => {
    // The stored choice comes from the one helper that owns the key, so this
    // screen group never reads browser storage itself.
    setLang(storedLanguage())
  }, [])

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr"
  }, [lang])

  const change = useCallback((next: JourneyLang) => {
    setLang(next)
    applyLanguage(next)
  }, [])

  return [lang, change]
}
