/**
 * Finding and action severity.
 *
 * Severity is never colour alone: every badge pairs an icon with its label, so
 * the state survives greyscale, colour blindness and print. Wording is the
 * prototype's own (src/components/ui/Badges.tsx).
 */

export type Severity = "critical" | "high" | "medium" | "low"

export interface SeverityMeta {
  en: string
  ar: string
  /** Token suffix: the badge uses --sq-<token>-bg / -ink / -border. */
  token: "critical" | "high" | "warning" | "neutral"
  /** Lucide icon name the badge renders. */
  icon: "alert-octagon" | "alert-triangle" | "shield-alert" | "minus"
}

export const SEVERITY: Readonly<Record<Severity, SeverityMeta>> = {
  critical: { en: "Critical", ar: "حرج", token: "critical", icon: "alert-octagon" },
  high: { en: "High", ar: "عالٍ", token: "high", icon: "alert-triangle" },
  medium: { en: "Medium", ar: "متوسط", token: "warning", icon: "shield-alert" },
  low: { en: "Low", ar: "منخفض", token: "neutral", icon: "minus" },
}

/** Every severity, most severe first: the order the registers and filters use. */
export const SEVERITY_ORDER: readonly Severity[] = ["critical", "high", "medium", "low"]

/** A stored severity string as a known severity, or null when the value is not one we render. */
export function asSeverity(value: string | null | undefined): Severity | null {
  return value === "critical" || value === "high" || value === "medium" || value === "low" ? value : null
}
