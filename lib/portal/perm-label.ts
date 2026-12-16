/** A readable label for a permission key, for the screens that have no catalogue entry.
 *
 *  The catalogue owns capability names, so this is only a fallback for a key the catalogue
 *  does not carry: it composes a phrase from the generic action and resource words, in the
 *  reader's language, and returns the key itself when it cannot do so in that language.
 *  It never capitalises a key and never falls back to English on an Arabic screen, because
 *  a capitalised key reads as a name and an English phrase reads as an untranslated one. */
export function permissionLabel(key: string, look: (copyKey: string) => string | null): string {
  const parts = key.split(".")
  const action = parts[parts.length - 1] ?? key
  const resource = parts.length >= 2 ? parts[parts.length - 2] : ""
  const act = look(`permact.${action}`)
  const res = resource ? look(`permres.${resource}`) : null
  if (!act) return key
  const text = [act, res].filter(Boolean).join(" ")
  return text.trim().length > 0 ? text : key
}
