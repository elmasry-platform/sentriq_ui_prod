"use client"

import Link from "next/link"
import { ShieldAlert } from "lucide-react"

import { useJourneyT } from "@/lib/sentriq/journey/i18n"

/**
 * A planned roadmap module: honest placeholder, no data, no working controls.
 * Shared by Hazards & Risk (Phase 4) and Incident Management (Phase 5).
 */
export function PlannedModule({
  priorityLine,
  title,
  summary,
  panelTitle,
  panelBody,
  disabledActions,
  phaseLine,
}: {
  priorityLine: string
  title: string
  summary: string
  panelTitle: string
  panelBody: string
  disabledActions: string[]
  phaseLine: string
}) {
  const t = useJourneyT()
  return (
    <section className="sq-panel border-s-[3px] border-s-[var(--sq-border-strong)] p-5">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--sq-coral-700)]">{t(priorityLine)}</p>
      <h2 className="mt-1 flex items-center gap-2 text-lg font-semibold text-[var(--sq-ink-950)]">
        <ShieldAlert className="h-5 w-5 text-[var(--sq-ink-600)]" aria-hidden="true" />
        {t(title)}
      </h2>
      <p className="mt-1 text-sm text-[var(--sq-ink-700)]">{t(summary)}</p>

      <div className="mt-4 rounded-[6px] border border-dashed border-[var(--sq-border-strong)] bg-[var(--sq-surface-subtle)] p-4">
        <p className="text-sm font-semibold text-[var(--sq-ink-900)]">{t(panelTitle)}</p>
        <p className="mt-1 text-xs text-[var(--sq-ink-600)]">{t(panelBody)}</p>
        <p className="mt-2 text-xs font-semibold text-[var(--sq-ink-700)]">{t(phaseLine)}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {disabledActions.map((action) => (
            <button key={action} type="button" className="sq-btn-secondary" disabled aria-disabled="true">
              {t(action)}
            </button>
          ))}
        </div>
      </div>

      <Link href="/hse/overview" className="mt-4 inline-block text-xs font-semibold text-[var(--sq-blue-700)] hover:underline">
        {t("Back to HSE Overview")}
      </Link>
    </section>
  )
}
