"use client"

import { Chip } from "@/components/sentriq/journey/Badges"
import { JourneyShell } from "@/components/sentriq/journey/JourneyShell"
import { useJourneyT } from "@/lib/sentriq/journey/i18n"
import { useJourneyHead } from "@/lib/sentriq/journey/i18n"

/**
 * S30 — Platform access & governance model.
 *
 * A documented governance summary, not an editable screen. The visibility column
 * is built from the workspace names the string table already carries, and the
 * boundary column from the prototype's own boundary sentences, so nothing here
 * is prose invented for this screen.
 */
export default function PlatformAccessPage() {
  return (
    <JourneyShell
      title="Platform Access & Governance Model"
      subtitle="Effective scopes and architectural guardrails across Platform Operators, Tenant Superadmins, and Delegated HSE roles."
    >
      {() => <GovernanceTable />}
    </JourneyShell>
  )
}

type Workspace = "Platform" | "Company" | "HSE"

const ROWS: Array<{ role: string; sees: Workspace[]; boundary: string }> = [
  {
    role: "Platform Owner",
    sees: ["Platform", "Company", "HSE"],
    boundary: "Sole role permitted to add or deactivate Platform Subowners",
  },
  {
    role: "Platform Subowner",
    sees: ["Platform", "Company", "HSE"],
    boundary: "Cannot add or deactivate Platform Subowners",
  },
  {
    role: "Company Superadmin",
    sees: ["Company", "HSE"],
    boundary: "Never sees Platform Administration or other tenants",
  },
  {
    role: "Company Admin",
    sees: ["Company", "HSE"],
    boundary: "Cannot activate/suspend users; task-level explicit deny overrides allow",
  },
  {
    role: "Inspector",
    sees: ["HSE"],
    boundary: "Focused on assigned inspections and observations",
  },
  {
    role: "Action Assignee",
    sees: ["HSE"],
    boundary: "Moves Open → In Progress → Closure Requested; cannot self-close",
  },
  {
    role: "Closure Reviewer",
    sees: ["HSE"],
    boundary: "Must be distinct from Assignee; returning requires mandatory reason",
  },
]

function GovernanceTable() {
  const t = useJourneyT()
  const head = useJourneyHead()
  return (
    <section className="sq-panel overflow-hidden">
      <h2 className="border-b border-[var(--sq-border)] px-4 py-2.5 text-sm font-semibold text-[var(--sq-ink-950)]">
        {t("Effective Role Scope Summary")}
      </h2>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
                <tr className="bg-[var(--sq-surface-subtle)] text-[11px] uppercase tracking-wide text-[var(--sq-ink-600)]">
                  {head(["Role", "Workspace Visibility", "Key Governance Boundary"]).map((label) => (
                    <th key={label} className="px-4 py-2 text-start font-semibold">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
          <tbody className="divide-y divide-[var(--sq-border-subtle)]">
            {ROWS.map((row) => (
              <tr key={row.role}>
                <td className="px-4 py-2 font-medium">{t(row.role)}</td>
                <td className="px-4 py-2">
                  <span className="flex flex-wrap gap-1">
                    {row.sees.map((workspace) => (
                      <Chip key={workspace}>{t(workspace)}</Chip>
                    ))}
                  </span>
                </td>
                <td className="px-4 py-2 text-xs text-[var(--sq-ink-700)]">{t(row.boundary)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
