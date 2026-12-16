/**
 * A capability's name, from the catalogue that owns it.
 *
 * The permission catalogue is a database object: it holds every capability key with its
 * English and Arabic names, and GET /v1/access-rules/catalogue serves it read-only. A
 * screen renders the name from there, in the reader's language, and keeps the key as the
 * small secondary reference — never a name built by capitalising the key's last segment,
 * because that produces English inside an Arabic list and looks like a real name.
 *
 * If the catalogue has no name for a key, or the catalogue could not be read at all, the
 * key itself is shown. That is visibly a key, which is honest, rather than an invented
 * name, which is not.
 */

export type CapabilityLang = "en" | "ar"

export interface CatalogueEntry {
  permissionKey: string
  moduleKey: string | null
  featureKey: string | null
  labelEn: string | null
  labelAr: string | null
  /** The module's own names, joined from core.modules by the catalogue route. */
  moduleLabelEn?: string | null
  moduleLabelAr?: string | null
}

export interface CatalogueName {
  /** What the screen shows. */
  text: string
  /** False when the text is the key because no name was available. */
  fromCatalogue: boolean
}

export function capabilityName(entry: CatalogueEntry | undefined, key: string, lang: CapabilityLang): CatalogueName {
  if (!entry) return { text: key, fromCatalogue: false }
  const named = lang === "ar" ? (entry.labelAr ?? entry.labelEn) : (entry.labelEn ?? entry.labelAr)
  const text = named && named.trim().length > 0 ? named : key
  return { text, fromCatalogue: text !== key }
}

/** A module's name, from the same catalogue row, by the same rule. */
export function moduleName(entry: CatalogueEntry | undefined, key: string, lang: CapabilityLang): CatalogueName {
  if (!entry) return { text: key, fromCatalogue: false }
  const named = lang === "ar" ? (entry.moduleLabelAr ?? entry.moduleLabelEn) : (entry.moduleLabelEn ?? entry.moduleLabelAr)
  const text = named && named.trim().length > 0 ? named : key
  return { text, fromCatalogue: text !== key }
}

/** Index the catalogue by module key, taking the first row that names each module. */
export function indexModules(entries: readonly CatalogueEntry[] | null | undefined): Map<string, CatalogueEntry> {
  const byModule = new Map<string, CatalogueEntry>()
  for (const entry of entries ?? []) {
    if (entry && typeof entry.moduleKey === "string" && entry.moduleKey && !byModule.has(entry.moduleKey)) byModule.set(entry.moduleKey, entry)
  }
  return byModule
}

/** Index the catalogue by permission key. */
export function indexCatalogue(entries: readonly CatalogueEntry[] | null | undefined): Map<string, CatalogueEntry> {
  const byKey = new Map<string, CatalogueEntry>()
  for (const entry of entries ?? []) {
    if (entry && typeof entry.permissionKey === "string") byKey.set(entry.permissionKey, entry)
  }
  return byKey
}
