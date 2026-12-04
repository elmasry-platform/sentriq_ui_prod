"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { PlatformShell } from "@/components/platform/shell"
import { MemberAccessPage } from "@/components/portal/member-access-page"
import { PortalError, PortalLoading } from "@/components/portal/states"
import { rpc } from "@/lib/portal/api"
import { useFriendlyError, useT } from "@/lib/portal/i18n"

/** Withdrawn powers hide their actions up front; the server still enforces every withdrawal. */
function Panels({ accessToken }: { accessToken: string }) {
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
    <MemberAccessPage accessToken={accessToken}
      canLifecycle={perms["membership.lifecycle"] !== false}
      canPermissions={perms["member.permissions"] === true}
      canEntitlements={perms["member.entitlements"] === true} />
  )
}

export default function SubownerAccessPage() {
  return (
    <PlatformShell expect="subowner" route="/portal/subowner/access" titleKey="nav.access" subtitleKey="access.subtitle">
      {({ session }) => <Panels accessToken={session.accessToken} />}
    </PlatformShell>
  )
}
