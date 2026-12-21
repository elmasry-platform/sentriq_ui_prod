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
    <section className="sq-panel border-s-[3px] border-s-[#C9C1B2] p-6">
      <p className="sq-kicker text-[#B53717]">{t(priorityLine)}</p>
      <h2 className="mt-1.5 flex items-center gap-2 text-[17px] font-semibold text-[#14171D]">
        <ShieldAlert className="h-4.5 w-4.5 text-[#5B564D]" aria-hidden="true" />
        {t(title)}
      </h2>
      <p className="mt-1.5 max-w-2xl text-[13.5px] leading-relaxed text-[#5B564D]">{t(summary)}</p>

      <div className="mt-5 rounded-[6px] border border-dashed border-[#C9C1B2] bg-[#F5F2EB] p-4">
        <p className="text-[14px] font-semibold text-[#14171D]">{t(panelTitle)}</p>
        <p className="mt-1 text-[13px] leading-relaxed text-[#5B564D]">{t(panelBody)}</p>
        <p className="mt-2.5 text-[12px] font-medium text-[#3D424D]">{t(phaseLine)}</p>
        <div className="mt-3.5 flex flex-wrap gap-2">
          {disabledActions.map((action) => (
            <button key={action} type="button" className="sq-btn-secondary" disabled aria-disabled="true">
              {t(action)}
            </button>
          ))}
        </div>
      </div>

      <Link
        href="/hse/overview"
        className="mt-5 inline-block text-[13px] font-medium text-[#14171D] underline decoration-[#C9C1B2] underline-offset-4 transition-colors hover:text-[#B53717] hover:decoration-[#B53717]"
      >
        {t("Back to HSE Overview")}
      </Link>
    </section>
  )
}
