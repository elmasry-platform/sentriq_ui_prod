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

/**
 * Read catalogue rows in either shape.
 *
 * The REST route serves camelCase; the Supabase RPC that returns the same catalogue
 * serves snake_case. Both are the catalogue, so both are accepted rather than one being
 * assumed: a screen should not go blank because it was handed the other spelling.
 */
export function normaliseCatalogueRows(rows: readonly Record<string, unknown>[] | null | undefined): CatalogueEntry[] {
  const text = (v: unknown): string | null => (typeof v === "string" && v.trim().length > 0 ? v : null)
  return (rows ?? []).flatMap((row) => {
    const permissionKey = text(row.permissionKey ?? row.permission_key)
    if (!permissionKey) return []
    return [{
      permissionKey,
      moduleKey: text(row.moduleKey ?? row.module_key),
      featureKey: text(row.featureKey ?? row.feature_key),
      labelEn: text(row.labelEn ?? row.label_en ?? row.label),
      labelAr: text(row.labelAr ?? row.label_ar),
      moduleLabelEn: text(row.moduleLabelEn ?? row.module_label_en ?? row.module_label),
      moduleLabelAr: text(row.moduleLabelAr ?? row.module_label_ar),
    }]
  })
}

/** Keys are compared the way a person reads them: trimmed, lower-cased, single-spaced. */
const normalKey = (key: string): string => key.trim().toLowerCase().replace(/\s+/g, " ")

/** Index the catalogue by permission key. */
export function indexCatalogue(entries: readonly CatalogueEntry[] | null | undefined): Map<string, CatalogueEntry> {
  const byKey = new Map<string, CatalogueEntry>()
  for (const entry of entries ?? []) {
    if (entry && typeof entry.permissionKey === "string") byKey.set(normalKey(entry.permissionKey), entry)
  }
  return byKey
}

/**
 * The name for a row's key.
 *
 * The row and the catalogue are two different reads, so their keys can differ in case or
 * spacing, and a row can carry a sub-capability the catalogue lists under its parent
 * (`…close_review.critical` under `…close_review`). Exact match first, then the longest
 * catalogue key the row's key extends, then the key itself. Anything else would be a
 * guess about a name.
 */
export function resolveName(catalogue: Map<string, CatalogueEntry>, key: string, lang: CapabilityLang): CatalogueName {
  const exact = catalogue.get(normalKey(key))
  if (exact) return capabilityName(exact, key, lang)
  let best: CatalogueEntry | undefined
  let bestLength = 0
  const target = normalKey(key)
  for (const [candidate, entry] of catalogue) {
    if (candidate.length > bestLength && target.startsWith(`${candidate}.`)) {
      best = entry
      bestLength = candidate.length
    }
  }
  return capabilityName(best, key, lang)
}
