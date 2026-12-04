"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { PlatformShell } from "@/components/platform/shell"
import { CompaniesPanel } from "@/components/portal/companies"
import { PortalError, PortalLoading } from "@/components/portal/states"
import { rpc } from "@/lib/portal/api"
import { useFriendlyError, useT } from "@/lib/portal/i18n"

/**
 * Sub-owner companies view: company-wide control only. People are managed on the
 * Member access page. Withdrawn powers hide their actions up front (the server
 * still enforces every withdrawal).
 */
function SubownerPanels({ accessToken }: { accessToken: string }) {
  const router = useRouter()
  const t = useT()
  const fe = useFriendlyError()
  const tokenRef = useRef(accessToken)
  tokenRef.current = accessToken
  const [perms, setPerms] = useState<Record<string, boolean> | null>(null)
  const [permError, setPermError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const reload = useCallback(() => {
    setPermError(null)
    setPerms(null)
    setTick((n) => n + 1)
  }, [])

  useEffect(() => {
    let active = true
    setPermError(null)
    rpc<{ rows?: { permission_key: string; granted: boolean }[] }>("my_platform_permissions", {}, tokenRef.current)
      .then((res) => {
        if (!active) return
        const map: Record<string, boolean> = {}
        for (const row of res.rows ?? []) map[row.permission_key] = row.granted
        setPerms(map)
      })
      .catch((e) => { if (active) setPermError(fe(e)) })
    return () => { active = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick])

  if (permError) return <PortalError message={permError} onRetry={reload} />
  if (!perms) return <PortalLoading label={t("caps.checking")} />

  return (
    <div className="platform-stack">
      <CompaniesPanel
        accessToken={accessToken}
        allowLifecycle
        canLifecycle={perms["company.lifecycle"] !== false}
        canModules={perms["entitlement.issue"] !== false}
        onInviteSuperadmin={perms["company.create"] !== false && perms["superadmin.invite"] !== false ? (c) => router.push(`/portal/subowner/invitations?company=${c.id}&level=company_superadmin`) : undefined} openLabelKey="companies.openAccess"
        onOpen={(c) => router.push(`/portal/subowner/access?company=${c.id}`)}
      />
    </div>
  )
}

export default function SubownerCompaniesPage() {
  return (
    <PlatformShell expect="subowner" route="/portal/subowner" titleKey="nav.companies" subtitleKey="subowner.companies.subtitle">
      {({ session }) => <SubownerPanels accessToken={session.accessToken} />}
    </PlatformShell>
  )
}
