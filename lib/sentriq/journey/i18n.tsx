"use client"

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react"

import { COPY_AR } from "../copy-ar"
import { COPY_AR_JOURNEY } from "./copy-ar-journey"
import { COPY_AR_PROTOTYPE } from "./copy-ar-prototype"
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

/**
 * Two approved sources, in order: the catalogue generated from docs/spec/COPY.md, then
 * the journey's own strings that the prototype's inline copy covers
 * (lib/sentriq/journey/copy-ar-prototype.ts). Anything neither carries renders in
 * English, and docs/spec/COPY-GAP.md is the counted list of those.
 */
export function journeyText(lang: JourneyLang, en: string): string {
  if (lang === "en") return en
  return COPY_AR_LOOKUP[en] ?? COPY_AR_PROTOTYPE[en] ?? COPY_AR_JOURNEY[en] ?? en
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
 * A table header row, in one language.
 *
 * A row that renders some headers in Arabic and others in English reads as a broken
 * screen, not as a known gap: the eye sees the mix before it sees the cause. So a row
 * is translated only when every label in it has approved Arabic; otherwise the whole
 * row stays English, which is one language rather than two. The strings still missing
 * are the counted ones in docs/spec/COPY-GAP.md.
 */
export function useJourneyHead(): (labels: readonly string[]) => string[] {
  const lang = useJourneyLang()
  return useCallback(
    (labels: readonly string[]) => {
      if (lang === "en") return [...labels]
      const translated = labels.map((label) => journeyText(lang, label))
      return translated.every((label, index) => label !== labels[index]) ? translated : [...labels]
    },
    [lang],
  )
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
