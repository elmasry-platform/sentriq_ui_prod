"use client"

import { useEffect, useState } from "react"
import { PlatformShell } from "@/components/platform/shell"
import { InspectionsReal } from "@/components/portal/inspections-real"
import { PortalEmpty, PortalLoading } from "@/components/portal/states"
import { getCapabilities, moduleExplicitlyDisabled } from "@/lib/portal/api"

export default function PortalInspectionsPage() {
  return (
    <PlatformShell
      expect={["admin", "employee", "superadmin"]}
      route="/portal/inspections"
      titleKey="nav.inspections"
      subtitleKey="inspections.subtitle"
    >
      {({ session, identity }) => {
        if (!identity.tenantId) {
          return <PortalEmpty titleKey="emp.noMembership.title" hintKey="emp.noMembership.hint" />
        }
        return (
          <InspectionsModule
            accessToken={session.accessToken}
            tenantId={identity.tenantId}
            userId={session.userId}
            membershipId={identity.membershipId ?? null}
            role={identity.role}
          />
        )
      }}
    </PlatformShell>
  )
}

/** The HSE module can be switched off for a company. The backend is the authority; this only keeps the register out of reach when it says so. */
function InspectionsModule({ accessToken, tenantId, userId, membershipId, role }: { accessToken: string; tenantId: string; userId: string; membershipId: string | null; role: Parameters<typeof InspectionsReal>[0]["role"] }) {
  const [state, setState] = useState<"checking" | "off" | "on">("checking")
  useEffect(() => {
    let live = true
    getCapabilities(accessToken, tenantId)
      .then((caps) => { if (live) setState(moduleExplicitlyDisabled(caps, "hse") ? "off" : "on") })
      // A capabilities read that fails must not hide a module the person can use; the screen's own calls still enforce access.
      .catch(() => { if (live) setState("on") })
    return () => { live = false }
  }, [accessToken, tenantId])
  if (state === "checking") return <PortalLoading label="Inspections" />
  if (state === "off") return <PortalEmpty titleKey="inspections.noModule.title" hintKey="inspections.noModule.hint" />
  return <InspectionsReal accessToken={accessToken} tenantId={tenantId} userId={userId} membershipId={membershipId} role={role} />
}
