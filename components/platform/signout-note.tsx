"use client"

import { t, type PortalLang } from "@/lib/portal/i18n"

/** Message while signing out, and the "Sign out anyway" choice if sign-out fails. */
export function SignOutNote({ state, lang, onAnyway }: { state: "busy" | "failed" | "offline"; lang: PortalLang; onAnyway: () => void }) {
  const ar = lang === "ar"
  return (
    <div className="platform-signout-note" role="alert" dir={ar ? "rtl" : "ltr"}>
      <p>{state === "busy" ? t(lang, "signout.busy") : state === "offline" ? t(lang, "signout.offline") : t(lang, "signout.failed")}</p>
      {state !== "busy" && (
        <>
          <p>{t(lang, "signout.retryHint")}</p>
          <button type="button" className="button-outline" onClick={onAnyway}>{t(lang, "signout.anyway")}</button>
        </>
      )}
    </div>
  )
}
