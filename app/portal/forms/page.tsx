"use client"

import { PlatformShell } from "@/components/platform/shell"
import { FormsReal } from "@/components/portal/forms-real"
import { PortalEmpty } from "@/components/portal/states"

// Real Forms screen for company roles. The Backend decides what each person may see and do (403 shows as plain text).
export default function PortalFormsPage() {
  return (
    <PlatformShell expect={["admin", "employee", "superadmin"]} route="/portal/forms" titleKey="nav.forms">
      {({ session, identity }) => {
        if (!identity.tenantId) return <PortalEmpty titleKey="emp.noMembership.title" hintKey="emp.noMembership.hint" />
        return <FormsReal accessToken={session.accessToken} tenantId={identity.tenantId} userId={session.userId} />
      }}
    </PlatformShell>
  )
}
