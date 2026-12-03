/** ONE language setting for every page (demo entry, /demo, /app, portal, login, home). Mock/UI only.
 *  The unified key is the truth. The two older keys are still written so every older reader stays in step. */
export const LANGUAGE_KEY = "sentriq-lang"
export const LEGACY_LANGUAGE_KEYS = ["sentriq-portal-lang", "sentriq-demo-language"] as const
export type SiteLanguage = "en" | "ar"
type Store = Pick<Storage, "getItem" | "setItem">
const ok = (v: string | null): v is SiteLanguage => v === "en" || v === "ar"

export function readLanguage(local: Store, session?: Store): SiteLanguage {
  for (const key of [LANGUAGE_KEY, ...LEGACY_LANGUAGE_KEYS]) { const v = local.getItem(key); if (ok(v)) return v }
  for (const key of [LANGUAGE_KEY, ...LEGACY_LANGUAGE_KEYS]) { const v = session?.getItem(key) ?? null; if (ok(v)) return v }
  return "en"
}
export function writeLanguage(language: SiteLanguage, local: Store, session?: Store) {
  for (const key of [LANGUAGE_KEY, ...LEGACY_LANGUAGE_KEYS]) { try { local.setItem(key, language); session?.setItem(key, language) } catch { /* no storage */ } }
}
/** Browser helper: persist and put lang and dir on <html> at once. */
export function applyLanguage(language: SiteLanguage) {
  try { writeLanguage(language, window.localStorage, window.sessionStorage) } catch { /* no storage */ }
  document.documentElement.lang = language; document.documentElement.dir = language === "ar" ? "rtl" : "ltr"
  try { window.dispatchEvent(new Event("sentriq-language")) } catch { /* no events */ }
}
export function storedLanguage(): SiteLanguage { try { return readLanguage(window.localStorage, window.sessionStorage) } catch { return "en" } }
/** Runs before first paint on every route, so lang and dir are right before React starts. */
export const LANGUAGE_BOOT_SCRIPT = `try{var k=["${LANGUAGE_KEY}","${LEGACY_LANGUAGE_KEYS[0]}","${LEGACY_LANGUAGE_KEYS[1]}"],l=null,i;for(i=0;i<k.length&&!l;i++){var v=localStorage.getItem(k[i]);if(v==="ar"||v==="en")l=v}if(l){for(i=0;i<k.length;i++)localStorage.setItem(k[i],l)}var e=document.documentElement;if(l==="ar"){e.lang="ar";e.dir="rtl"}else{e.lang="en";e.dir="ltr"}}catch(_){}`
