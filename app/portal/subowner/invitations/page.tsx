"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { PlatformShell } from "@/components/platform/shell"
import { InvitationsPage } from "@/components/portal/invitations"
import { PortalError, PortalLoading } from "@/components/portal/states"
import { rpc } from "@/lib/portal/api"
import { useFriendlyError, useT } from "@/lib/portal/i18n"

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
    <InvitationsPage
      accessToken={accessToken}
      canCreate={perms["superadmin.invite"] !== false}
      canRevoke={perms["invitation.revoke"] !== false}
    />
  )
}

export default function SubownerInvitationsPage() {
  return (
    <PlatformShell expect="subowner" route="/portal/subowner/invitations" titleKey="nav.invitations" subtitleKey="invites.subtitle">
      {({ session }) => <Panels accessToken={session.accessToken} />}
    </PlatformShell>
  )
}
