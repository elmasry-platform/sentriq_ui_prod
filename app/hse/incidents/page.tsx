"use client"

import { JourneyShell } from "@/components/sentriq/journey/JourneyShell"
import { PlannedModule } from "@/components/sentriq/journey/PlannedModule"

/**
 * S24 — Incident Management (planned, Priority 5, last).
 *
 * Same shape as the Hazards & Risk placeholder: roadmap only, no data, no
 * controls, and the copy says so.
 */
export default function IncidentsPage() {
  return (
    <JourneyShell title="Incident Management">
      {() => (
        <PlannedModule
          priorityLine="PRIORITY 5 (LAST) · PLANNED ROADMAP MODULE"
          title="Incident Management"
          summary="Incident and near-miss intake, formal root-cause investigation timelines, and corrective action linkage."
          panelTitle="Incident Reporting & Root-Cause Investigation (Phase 5)"
          panelBody="Authoritative priority order places Incident Management LAST (Phase 5) after Operational Structure, Forms & Inspections, Corrective Actions, and Hazards & Risk."
          phaseLine="Scheduled Last in HSE Delivery Order — Disabled in Current Release"
          disabledActions={["Report Incident (Phase 5)", "Start Investigation (Phase 5)"]}
        />
      )}
    </JourneyShell>
  )
}
