"use client"

import { PlatformShell } from "@/components/platform/shell"
import { DashboardReal } from "@/components/portal/dashboard-real"
import { PortalEmpty } from "@/components/portal/states"

export default function PortalDashboardPage() {
  return (
    <PlatformShell
      expect={["admin", "employee", "superadmin"]}
      route="/portal/dashboard"
      titleKey="nav.dashboard"
      subtitleKey="dashboard.subtitle"
    >
      {({ session, identity }) => {
        if (!identity.tenantId) {
          return <PortalEmpty titleKey="emp.noMembership.title" hintKey="emp.noMembership.hint" />
        }
        return <DashboardReal accessToken={session.accessToken} tenantId={identity.tenantId} />
      }}
    </PlatformShell>
  )
}
