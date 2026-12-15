"use client"

import { JourneyShell } from "@/components/sentriq/journey/JourneyShell"
import { PlannedModule } from "@/components/sentriq/journey/PlannedModule"

/** S23 — Hazards & Risk (planned, Priority 4). */
export default function HazardsRiskPage() {
  return (
    <JourneyShell title="Hazards & Risk">
      {() => (
        <PlannedModule
          priorityLine="PRIORITY 4 · PLANNED ROADMAP MODULE"
          title="Hazards & Risk Register"
          summary="Site-scoped hazard registers, likelihood-by-severity risk matrices, and hierarchy-of-controls verification."
          panelTitle="Site Hazard Register & Control Assessment (Phase 4)"
          panelBody="Planned capabilities include operational activity hazard identification, residual risk scoring, and direct linkage to inspection control verification questions."
          phaseLine="Planned Future Module — Intentionally Disabled in Current Release"
          disabledActions={["Log Hazard (Planned Phase 4)", "Open Risk Matrix (Planned Phase 4)"]}
        />
      )}
    </JourneyShell>
  )
}
