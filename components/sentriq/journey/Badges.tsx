"use client"

import { AlertOctagon, AlertTriangle, CheckCircle2, Clock, Minus, ShieldAlert } from "lucide-react"

import { statusLabel, type StatusTone } from "@/lib/sentriq/journey/status"
import { asSeverity, SEVERITY } from "@/lib/sentriq/journey/severity"
import { useJourneyLang } from "@/lib/sentriq/journey/i18n"
import { formatEnumLabel } from "@/lib/sentriq/journey/elite-format"

/**
 * Status and severity badges.
 *
 * Every state pairs an icon, a label and a hairline semantic border, never colour alone.
 * Restrained Industrial palette: Emerald (verified/closed), Amber (review/pending),
 * Vermilion (critical/overdue/open), Warm Stone (neutral/draft). Zero generic blue.
 */

const TONE_CLASS: Record<StatusTone | "high", string> = {
  success: "bg-[#E4F4EE] text-[#0F5D47] border-[#B6E0D1]",
  info: "bg-[#ECE8DF] text-[#14171D] border-[#C9C1B2]",
  review: "bg-[#FBF1DF] text-[#925B0D] border-[#E7CFA1]",
  warning: "bg-[#FBF1DF] text-[#925B0D] border-[#E7CFA1]",
  high: "bg-[#FCEAE4] text-[#B53717] border-[#F2C3B5]",
  critical: "bg-[#FCEAE4] text-[#B53717] border-[#F2C3B5]",
  neutral: "bg-[#ECE8DF] text-[#5B564D] border-[#DDD7CA]",
}

const TONE_ICON: Record<StatusTone, typeof AlertTriangle> = {
  success: CheckCircle2,
  info: Clock,
  review: ShieldAlert,
  warning: AlertTriangle,
  critical: AlertOctagon,
  neutral: Minus,
}

/** A stored status code rendered with its label. Unknown codes are humanised cleanly. */
export function StatusBadge({ status, className = "" }: { status: string | null | undefined; className?: string }) {
  const lang = useJourneyLang()
  const label = statusLabel(status)
  if (!status) return <span className="text-[#7A756A]">—</span>
  if (!label) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-[5px] border border-[#DDD7CA] bg-[#ECE8DF] px-2 py-0.5 text-[12px] font-medium text-[#3D424D] ${className}`}
        title={status}
      >
        <span>{formatEnumLabel(status, lang)}</span>
      </span>
    )
  }
  const Icon = TONE_ICON[label.tone]
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[5px] border px-2 py-0.5 text-[12px] font-medium ${TONE_CLASS[label.tone]} ${className}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{lang === "ar" ? label.ar : label.en}</span>
    </span>
  )
}

const SEVERITY_ICON = {
  "alert-octagon": AlertOctagon,
  "alert-triangle": AlertTriangle,
  "shield-alert": ShieldAlert,
  minus: Minus,
} as const

/** Severity as icon + label, so it reads without colour. */
export function SeverityBadge({ severity, className = "" }: { severity: string | null | undefined; className?: string }) {
  const lang = useJourneyLang()
  const known = asSeverity(severity)
  if (!known) {
    return severity ? (
      <span className="rounded-[5px] border border-[#DDD7CA] bg-[#ECE8DF] px-2 py-0.5 text-[12px] font-medium text-[#5B564D]">
        {formatEnumLabel(severity, lang)}
      </span>
    ) : (
      <span className="text-[#7A756A]">—</span>
    )
  }
  const meta = SEVERITY[known]
  const Icon = SEVERITY_ICON[meta.icon]
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[5px] border px-2 py-0.5 text-[12px] font-medium ${TONE_CLASS[meta.token]} ${className}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{lang === "ar" ? meta.ar : meta.en}</span>
    </span>
  )
}

/** A small neutral chip: counts, "Planned", "Rev 4", a site code. */
export function Chip({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-[4px] border border-[#DDD7CA] bg-[#ECE8DF] px-1.5 py-0.5 text-[11.5px] font-medium tabular-nums text-[#3D424D] ${className}`}
    >
      {children}
    </span>
  )
}
