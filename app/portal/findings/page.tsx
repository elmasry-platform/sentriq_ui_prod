"use client"

import { PlatformShell } from "@/components/platform/shell"
import { FindingsReal } from "@/components/portal/findings-real"
import { PortalEmpty } from "@/components/portal/states"

export default function PortalFindingsPage() {
  return (
    <PlatformShell
      expect={["admin", "employee", "superadmin"]}
      route="/portal/findings"
      titleKey="nav.findings"
      subtitleKey="findings.subtitle"
    >
      {({ session, identity }) => {
        if (!identity.tenantId) {
          return <PortalEmpty titleKey="emp.noMembership.title" hintKey="emp.noMembership.hint" />
        }
        return <FindingsReal accessToken={session.accessToken} tenantId={identity.tenantId} role={identity.role} />
      }}
    </PlatformShell>
  )
}
