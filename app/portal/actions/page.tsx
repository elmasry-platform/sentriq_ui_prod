"use client"

import { PlatformShell } from "@/components/platform/shell"
import { ActionsReal } from "@/components/portal/actions-real"
import { PortalEmpty } from "@/components/portal/states"

export default function PortalActionsPage() {
  return (
    <PlatformShell
      expect={["admin", "employee", "superadmin"]}
      route="/portal/actions"
      titleKey="nav.actions"
      subtitleKey="actions.subtitle"
    >
      {({ session, identity }) => {
        if (!identity.tenantId) {
          return <PortalEmpty titleKey="emp.noMembership.title" hintKey="emp.noMembership.hint" />
        }
        return (
          <ActionsReal
            accessToken={session.accessToken}
            tenantId={identity.tenantId}
            membershipId={identity.membershipId ?? null}
            userId={session.userId}
            role={identity.role}
          />
        )
      }}
    </PlatformShell>
  )
}
