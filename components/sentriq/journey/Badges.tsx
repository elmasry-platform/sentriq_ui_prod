"use client"

import { AlertOctagon, AlertTriangle, Minus, ShieldAlert } from "lucide-react"

import { statusLabel, type StatusTone } from "@/lib/sentriq/journey/status"
import { asSeverity, SEVERITY } from "@/lib/sentriq/journey/severity"
import { useJourneyLang } from "@/lib/sentriq/journey/i18n"

/**
 * Status and severity badges.
 *
 * Every state pairs an icon, a label and a semantic border, never colour alone.
 * Arabic comes from the catalogue (statuses) or from the prototype's own badge
 * table (severities), so nothing here is translated at the call site.
 */

const TONE_CLASS: Record<StatusTone | "high", string> = {
  success: "bg-[var(--sq-success-bg)] text-[var(--sq-success-ink)] border-[var(--sq-success-border)]",
  info: "bg-[var(--sq-info-bg)] text-[var(--sq-info-ink)] border-[var(--sq-info-border)]",
  review: "bg-[var(--sq-review-bg)] text-[var(--sq-review-ink)] border-[var(--sq-review-border)]",
  warning: "bg-[var(--sq-warning-bg)] text-[var(--sq-warning-ink)] border-[var(--sq-warning-border)]",
  high: "bg-[var(--sq-high-bg)] text-[var(--sq-high-ink)] border-[var(--sq-high-border)]",
  critical: "bg-[var(--sq-critical-bg)] text-[var(--sq-critical-ink)] border-[var(--sq-critical-border)]",
  neutral: "bg-[var(--sq-surface-subtle)] text-[var(--sq-ink-700)] border-[var(--sq-border-strong)]",
}

const TONE_ICON: Record<StatusTone, typeof AlertTriangle> = {
  success: AlertOctagon,
  info: AlertTriangle,
  review: ShieldAlert,
  warning: AlertTriangle,
  critical: AlertOctagon,
  neutral: Minus,
}

/** A stored status code rendered with its label. An unknown code prints itself, never a guess. */
export function StatusBadge({ status, className = "" }: { status: string | null | undefined; className?: string }) {
  const lang = useJourneyLang()
  const label = statusLabel(status)
  if (!status) return <span className="text-[var(--sq-ink-400)]">—</span>
  if (!label) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--sq-border-strong)] bg-[var(--sq-surface-subtle)] px-2 py-0.5 text-xs font-semibold text-[var(--sq-ink-700)] ${className}`}
        title={status}
      >
        <bdi dir="ltr" className="font-mono">
          {status}
        </bdi>
      </span>
    )
  }
  const Icon = TONE_ICON[label.tone]
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[4px] border px-2 py-0.5 text-xs font-semibold ${TONE_CLASS[label.tone]} ${className}`}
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
      <bdi dir="ltr" className="font-mono text-xs text-[var(--sq-ink-600)]">
        {severity}
      </bdi>
    ) : (
      <span className="text-[var(--sq-ink-400)]">—</span>
    )
  }
  const meta = SEVERITY[known]
  const Icon = SEVERITY_ICON[meta.icon]
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[4px] border px-2 py-0.5 text-xs font-semibold ${TONE_CLASS[meta.token]} ${className}`}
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
      className={`inline-flex items-center whitespace-nowrap rounded-[4px] border border-[var(--sq-border)] bg-[var(--sq-surface-subtle)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--sq-ink-700)] ${className}`}
    >
      {children}
    </span>
  )
}
