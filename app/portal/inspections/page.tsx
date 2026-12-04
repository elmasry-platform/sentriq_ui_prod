"use client"

import { PlatformShell } from "@/components/platform/shell"
import { InspectionsReal } from "@/components/portal/inspections-real"
import { PortalEmpty } from "@/components/portal/states"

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
          <InspectionsReal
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
