"use client"

import { useJourneyLang } from "@/lib/sentriq/journey/i18n"

/**
 * A capability or a module, named for a reader.
 *
 * The catalogue now carries Arabic for every capability key and every module, so the
 * Arabic name is the label an Arabic screen shows. The technical key stays underneath
 * in small monospace text, because an administrator comparing a screen against an
 * exception record or a database row needs the key that row actually holds.
 *
 * When the catalogue has no Arabic for a name the key becomes the label and is marked
 * as such, rather than an English name passing for Arabic: that case is visible in
 * review, and it is the only way this component can report a gap in data the copy scan
 * cannot see.
 */
export function TechnicalLabel({
  name,
  nameAr,
  fallbackKey,
  secondary = true,
}: {
  name: string | null
  nameAr: string | null
  /** The identifier that always resolves: a capability key or a module key. */
  fallbackKey: string
  /** Hide the key line where the surface already shows it. */
  secondary?: boolean
}) {
  const lang = useJourneyLang()
  const arabic = lang === "ar"
  const missing = arabic && !nameAr
  const primary = arabic ? (nameAr ?? fallbackKey) : (name ?? fallbackKey)

  return (
    <span className="block">
      <span
        className={`block font-medium ${missing ? "font-mono text-[11px] text-[var(--sq-ink-600)]" : ""}`}
        data-name-source={missing ? "key" : arabic ? "ar" : "en"}
      >
        {primary}
      </span>
      {secondary ? (
        <span className="block font-mono text-[11px] text-[var(--sq-ink-600)]" dir="ltr">
          {fallbackKey}
        </span>
      ) : null}
    </span>
  )
}
