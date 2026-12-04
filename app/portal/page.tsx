"use client"

import { useEffect, useState } from "react"
import { ApiError } from "@/lib/portal/api"
import { usePortalSession } from "@/lib/portal/session"
import { resolveIdentity } from "@/lib/portal/identity"
import { PortalLoading, PortalError } from "@/components/portal/states"
import { PortalLangProvider, friendlyErrorLang, t, useStoredPortalLang } from "@/lib/portal/i18n"

export default function PortalIndex() {
  const [lang] = useStoredPortalLang()
  return (
    <PortalLangProvider value={lang}>
      <PortalIndexInner lang={lang} />
    </PortalLangProvider>
  )
}

function PortalIndexInner({ lang }: { lang: "en" | "ar" }) {
  const { session, loading } = usePortalSession()
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    document.title = `${t(lang, "portal.opening")} · SENTRIQ`
  }, [lang])

  useEffect(() => {
    if (loading) return
    // Full navigations, not router.replace: in the static export router.replace
    // never commits here, and it can also race supabase session persistence
    // (same reason the login page assigns window.location).
    if (!session) { window.location.assign("/portal/login"); return }
    let active = true
    const preferred = new URLSearchParams(window.location.search).get("workspace") || undefined
    resolveIdentity(session.accessToken, session.userId, preferred)
      .then((identity) => {
        if (!active) return
        if (identity.role === "owner") window.location.assign("/portal/owner")
        else if (identity.role === "subowner") window.location.assign("/portal/subowner")
        else if (identity.role === "superadmin") window.location.assign(preferred && identity.tenantId === preferred ? `/portal/superadmin?workspace=${encodeURIComponent(preferred)}` : "/portal/superadmin")
        else if (identity.membershipStatus === "none" || identity.operatorRole === "inactive") window.location.assign("/portal/employee")
        else window.location.assign(preferred && identity.tenantId === preferred ? `/portal/${identity.role}?workspace=${encodeURIComponent(preferred)}` : `/portal/${identity.role}`)
      })
      .catch((e) => {
        if (!active) return
        if ((e instanceof ApiError && e.status === 401) || (e instanceof Error && e.message === "request_failed_401")) {
          window.location.assign("/portal/login")
          return
        }
        setError(e instanceof Error ? e.message : "identity_resolution_failed")
      })
    return () => { active = false }
  }, [session, loading, tick])

  if (error) return <main className="platform-boot"><PortalError message={friendlyErrorLang(lang, error)} onRetry={() => { setError(null); setTick((v) => v + 1) }} /></main>
  return <main className="platform-boot"><PortalLoading label={t(lang, "portal.opening")} /></main>
}
