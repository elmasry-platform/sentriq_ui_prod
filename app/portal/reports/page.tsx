"use client"

import { PlatformShell } from "@/components/platform/shell"
import { ReportsReal } from "@/components/portal/reports-real"
import { PortalEmpty } from "@/components/portal/states"

export default function PortalReportsPage() {
  return (
    <PlatformShell
      expect={["admin", "employee", "superadmin"]}
      route="/portal/reports"
      titleKey="nav.reports"
      subtitleKey="reports.subtitle"
    >
      {({ session, identity }) => {
        if (!identity.tenantId) {
          return <PortalEmpty titleKey="emp.noMembership.title" hintKey="emp.noMembership.hint" />
        }
        return <ReportsReal accessToken={session.accessToken} tenantId={identity.tenantId} />
      }}
    </PlatformShell>
  )
}
