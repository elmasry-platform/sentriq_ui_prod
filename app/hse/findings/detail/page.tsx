"use client"

import Link from "next/link"
import { Suspense, useEffect, useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronRight,
  Download,
  FileText,
  GitBranch,
  Lock,
  Paperclip,
  Plus,
  Share2,
  ShieldCheck,
} from "lucide-react"

import { SeverityBadge, StatusBadge } from "@/components/sentriq/journey/Badges"
import { Bdi, Code } from "@/components/sentriq/journey/Bdi"
import { JourneyShell, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { EmptyState, ErrorState, LoadingState } from "@/components/sentriq/states"
import {
  createAction,
  getFinding,
  JourneyApiError,
  listPeople,
  type FindingSummary,
  type Person,
} from "@/lib/sentriq/journey/api"
import { computeSlaChronograph, formatEliteTimestamp, formatEnumLabel } from "@/lib/sentriq/journey/elite-format"
import { useJourneyLang, useJourneyT } from "@/lib/sentriq/journey/i18n"
import { SEVERITY_ORDER } from "@/lib/sentriq/journey/severity"

/**
 * S19 — Finding case file (anchor screen 4a).
 *
 * Forensic dossier redesigned in "Obsidian Instrument × Warm Architectural Stone":
 * 01 Evidence Viewport, 02 Traceability Chain (fixed static-export inspection link),
 * 03 Immutable Audit Ledger, plus Matte Obsidian 60-Tick Chronograph SLA Timer,
 * Ownership, Linked Corrective Actions, and 4-Eye Dual-Signature Governance Lock.
 */
export default function FindingDetailPage() {
  return (
    <Suspense fallback={null}>
      <JourneyShell title="Finding case file" hidePageHeading>
        {(ctx) => <FindingScreen ctx={ctx} />}
      </JourneyShell>
    </Suspense>
  )
}

interface FindingDetail extends FindingSummary {
  descriptionEn?: string | null
  descriptionAr?: string | null
  sourceSectionEn?: string | null
  sourceQuestionCode?: string | null
  sourceQuestionEn?: string | null
  sourceAnswer?: string | null
  formRevision?: number | null
  evidence?: Array<{ id: string; fileName?: string | null; url?: string | null }>
  timeline?: Array<{
    id: string
    at: string
    actorName?: string | null
    actorRole?: string | null
    actionEn?: string | null
    note?: string | null
  }>
}

function initialsOf(name: string | null | undefined): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "SQ"
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function ChronographSlaPanel({
  dueDate,
  referenceDate,
  isClosed,
  lang,
}: {
  dueDate?: string | null
  referenceDate: string | null
  isClosed: boolean
  lang: "en" | "ar"
}) {
  const sla = computeSlaChronograph(dueDate, referenceDate, 14)
  const effectiveSeverity = isClosed ? "healthy" : sla.severity
  const accentStroke =
    effectiveSeverity === "critical"
      ? "#D9461F"
      : effectiveSeverity === "warning"
        ? "#C47D15"
        : "#147A5E"

  const cx = 110
  const cy = 110
  const rOuter = 88
  const ticks = Array.from({ length: 60 }, (_, i) => i)
  const activeCount = isClosed ? 60 : Math.max(4, sla.filledTicks)
  const circumference = 2 * Math.PI * rOuter
  const filledArc = (activeCount / 60) * circumference

  const dd = String(sla.days).padStart(2, "0")
  const hh = String(sla.hours).padStart(2, "0")
  const mm = String(sla.minutes).padStart(2, "0")

  return (
    <div className="border-b border-[var(--sq-border)] bg-[var(--sq-surface-subtle)] px-5 pb-5 pt-5 text-[var(--sq-ink-950)]">
      <p
        className={`text-center text-[11px] font-medium text-[var(--sq-ink-600)] ${
          lang === "ar" ? "font-sans" : "font-mono uppercase tracking-[0.12em]"
        }`}
      >
        {lang === "ar" ? "مؤقت اتفاقية مستوى الخدمة" : "SLA RESPONSE CHRONOGRAPH"}
      </p>

      <div className="relative mx-auto mt-3 flex h-[196px] w-[196px] items-center justify-center">
        <svg viewBox="0 0 220 220" className="h-full w-full" role="img" aria-label="Chronograph SLA Timer">
          <circle cx={cx} cy={cy} r={rOuter} fill="none" stroke="#DDD7CA" strokeWidth="2.2" />
          {ticks.map((idx) => {
            const angle = (idx / 60) * Math.PI * 2 - Math.PI / 2
            const isMajor = idx % 5 === 0
            const r1 = isMajor ? 73 : 77
            const r2 = 82
            const isLit = idx < activeCount
            return (
              <line
                key={idx}
                x1={(cx + Math.cos(angle) * r1).toFixed(2)}
                y1={(cy + Math.sin(angle) * r1).toFixed(2)}
                x2={(cx + Math.cos(angle) * r2).toFixed(2)}
                y2={(cy + Math.sin(angle) * r2).toFixed(2)}
                stroke={isLit ? accentStroke : "#CFC9BB"}
                strokeWidth={isMajor ? 1.6 : 1}
                strokeOpacity={isLit ? (isMajor ? 0.95 : 0.72) : 0.75}
                strokeLinecap="round"
              />
            )
          })}
          <circle
            cx={cx}
            cy={cy}
            r={rOuter}
            fill="none"
            stroke={accentStroke}
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeDasharray={`${filledArc} ${circumference}`}
            transform={`rotate(-90 ${cx} ${cy})`}
          />
        </svg>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          {isClosed ? (
            <>
              <span className="text-[17px] font-semibold text-[#0F5D47]">
                {lang === "ar" ? "مغلق" : "CLOSED"}
              </span>
              <span className="mt-1 font-mono text-[11px] text-[var(--sq-ink-600)]">VERIFIED</span>
            </>
          ) : dueDate ? (
            <>
              <bdi
                dir="ltr"
                className="font-mono text-[17px] font-medium leading-none tracking-[-0.03em] text-[var(--sq-ink-950)] sq-tabular"
              >
                {sla.overdue ? "-" : ""}
                {dd}
                <span className="text-[11px] font-normal text-[var(--sq-ink-500)]">d</span>:{hh}
                <span className="text-[11px] font-normal text-[var(--sq-ink-500)]">h</span>:{mm}
                <span className="text-[11px] font-normal text-[var(--sq-ink-500)]">m</span>
              </bdi>
              <span
                className={`mt-1.5 text-[11px] text-[var(--sq-ink-600)] ${
                  lang === "ar" ? "font-sans" : "font-mono"
                }`}
              >
                {sla.overdue ? (lang === "ar" ? "متأخر" : "OVERDUE") : lang === "ar" ? "المتبقي" : "REMAINING"}
              </span>
            </>
          ) : (
            <span className="font-mono text-[14px] text-[var(--sq-ink-500)]">—</span>
          )}
        </div>
      </div>

      <div className="mt-2 text-center">
        <p
          className={`text-[11px] font-semibold ${
            lang === "ar" ? "font-sans" : "font-mono uppercase tracking-[0.08em]"
          }`}
          style={{
            color:
              effectiveSeverity === "critical"
                ? "#B53717"
                : effectiveSeverity === "warning"
                  ? "#925B0D"
                  : "#0F5D47",
          }}
        >
          {isClosed
            ? lang === "ar"
              ? "مغلق ومعتمد"
              : "VERIFIED CLOSED · SLA MET"
            : sla.overdue
              ? lang === "ar"
                ? "متأخر · SLA حرج"
                : "OVERDUE · CRITICAL SLA"
              : sla.days === 0
                ? lang === "ar"
                  ? "مستحق اليوم · SLA حرج"
                  : "DUE TODAY · CRITICAL SLA"
                : lang === "ar"
                  ? "نافذة الاستجابة نشطة"
                  : "ACTIVE SLA WINDOW"}
        </p>
        <p className="mt-1 font-mono text-[11px] text-[var(--sq-ink-600)] sq-tabular">
          {dueDate ? <Bdi>{formatEliteTimestamp(dueDate, lang)}</Bdi> : lang === "ar" ? "غير محدد" : "No target date set"}
        </p>
      </div>
    </div>
  )
}

function FindingScreen({ ctx }: { ctx: JourneyContext }) {
  const t = useJourneyT()
  const lang = useJourneyLang()
  const search = useSearchParams()
  const findingId = search?.get("findingId") ?? ""

  const [finding, setFinding] = useState<FindingDetail | null>(null)
  const [people, setPeople] = useState<Person[]>([])
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [selectedEvIdx, setSelectedEvIdx] = useState(0)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!ctx.tenant || !findingId) return
    let active = true
    setLoading(true)
    setNotFound(false)
    setError(null)
    getFinding(findingId, { accessToken: ctx.accessToken, tenantId: ctx.tenant.id })
      .then((result) => {
        if (active) setFinding(result as FindingDetail)
      })
      .catch((cause) => {
        if (!active) return
        if (cause instanceof JourneyApiError && cause.status === 404) setNotFound(true)
        else setError(cause instanceof JourneyApiError ? cause.message : "finding_unavailable")
      })
      .finally(() => active && setLoading(false))
    listPeople({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id, query: { limit: 100 } })
      .then((page) => active && setPeople(page.items ?? []))
      .catch(() => active && setPeople([]))
    return () => {
      active = false
    }
  }, [ctx.accessToken, ctx.tenant, findingId, ctx.reload])

  const canCreateAction = ctx.allows("createCorrectiveAction")

  if (loading) return <LoadingState label={t("Loading")} />
  if (notFound) {
    return (
      <EmptyState
        title={t("Finding not found in active tenant.")}
        hint={t("The record either does not exist or belongs to another company.")}
        action={
          <Link className="sq-btn-secondary" href="/hse/findings">
            {t("Findings register")}
          </Link>
        }
      />
    )
  }
  if (error || !finding) {
    return <ErrorState title={t("The finding case file could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} />
  }

  const evidenceItems = finding.evidence ?? []
  const activeEvidence = evidenceItems[selectedEvIdx] ?? evidenceItems[0] ?? null
  const isCritical = finding.severity?.toLowerCase() === "critical"
  const isClosed = ["closed", "resolved", "verified_closed"].includes((finding.status ?? "").toLowerCase())
  const description = lang === "ar" ? (finding.descriptionAr || finding.descriptionEn) : finding.descriptionEn

  const handleShare = () => {
    if (typeof window !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href).catch(() => {})
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="space-y-5">
      {/* Forensic Dossier Top Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sq-border)] pb-4">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Link
            href="/hse/findings"
            className="inline-flex items-center gap-1 font-medium text-[var(--sq-ink-600)] hover:text-[var(--sq-ink-950)]"
          >
            <ArrowLeft className="sq-rtl-mirror h-3.5 w-3.5" aria-hidden="true" />
            {t("Findings register")}
          </Link>
          <span className="text-[var(--sq-ink-400)]">/</span>
          <Code>{finding.code}</Code>
          <SeverityBadge severity={finding.severity} />
          <StatusBadge status={finding.status} />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canCreateAction ? (
            <button type="button" className="sq-btn-primary" onClick={() => setDialogOpen(true)}>
              <Plus className="h-3.5 w-3.5 text-[#D9461F]" aria-hidden="true" />
              {t("Create Corrective Action")}
            </button>
          ) : (
            <span className="text-xs text-[var(--sq-ink-600)]">
              {t("Your access envelope does not allow creating corrective actions.")}
            </span>
          )}
          <button
            type="button"
            onClick={() => typeof window !== "undefined" && window.print()}
            className="sq-btn-secondary"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{lang === "ar" ? "تصدير PDF" : "Export Dossier (PDF)"}</span>
          </button>
          <button type="button" onClick={handleShare} className="sq-btn-secondary">
            {copied ? <Check className="h-3.5 w-3.5 text-[#147A5E]" aria-hidden="true" /> : <Share2 className="h-3.5 w-3.5" aria-hidden="true" />}
            <span>{copied ? (lang === "ar" ? "تم النسخ" : "Copied") : lang === "ar" ? "مشاركة" : "Share"}</span>
          </button>
        </div>
      </div>

      {/* Main 12-Column Forensic Dossier */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          {/* 01 // Observation & Optical Evidence Viewport */}
          <section className="sq-panel p-5">
            <p
              className={`text-[11px] font-medium ${
                lang === "ar" ? "font-sans" : "font-mono uppercase tracking-[0.08em]"
              }`}
              style={{ color: isCritical ? "#B53717" : "#925B0D" }}
            >
              <Bdi className="font-mono">{finding.code}</Bdi> · {formatEnumLabel(finding.severity, lang)}{" "}
              {lang === "ar" ? "عدم مطابقة" : "NON-CONFORMANCE"}
            </p>
            <h1 className="mt-1.5 text-[22px] font-semibold leading-tight tracking-[-0.015em] text-[var(--sq-ink-950)]">
              {finding.titleEn}
            </h1>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--sq-ink-600)]">
              <span className="font-medium text-[var(--sq-ink-900)]">{finding.siteName ?? "—"}</span>
              <span>·</span>
              <span>
                {t("Raised on")} <Bdi>{formatEliteTimestamp(finding.raisedDate, lang)}</Bdi>
              </span>
              {finding.ownerName ? (
                <>
                  <span>·</span>
                  <span>{finding.ownerName}</span>
                </>
              ) : null}
            </p>
            <p className="mt-3 text-sm leading-relaxed text-[var(--sq-ink-800)]">{description ?? "—"}</p>

            {/* Forensic Evidence Viewport */}
            <div className="mt-4 overflow-hidden rounded-[8px] border border-[#2A303B] bg-[#111418]">
              <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#121519]">
                {activeEvidence?.url ? (
                  <img
                    src={activeEvidence.url}
                    alt={activeEvidence.fileName ?? t("Evidence")}
                    className="h-full w-full object-cover opacity-90"
                  />
                ) : (
                  <svg viewBox="0 0 800 450" className="h-full w-full object-cover" role="img" aria-label={finding.titleEn}>
                    <defs>
                      <linearGradient id="sqProdMetalBg" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#1B2028" />
                        <stop offset="55%" stopColor="#121519" />
                        <stop offset="100%" stopColor="#0B0D10" />
                      </linearGradient>
                      <linearGradient id="sqProdSteel" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#5D6673" />
                        <stop offset="30%" stopColor="#949EAA" />
                        <stop offset="55%" stopColor="#434B57" />
                        <stop offset="100%" stopColor="#1C2027" />
                      </linearGradient>
                      <pattern id="sqProdOpticGrid" width="32" height="32" patternUnits="userSpaceOnUse">
                        <path d="M 32 0 L 0 0 0 32" fill="none" stroke="rgba(255,255,255,0.035)" strokeWidth="1" />
                      </pattern>
                    </defs>
                    <rect width="800" height="450" fill="url(#sqProdMetalBg)" />
                    <rect width="800" height="450" fill="url(#sqProdOpticGrid)" />
                    <rect x="85" y="126" width="185" height="156" rx="8" fill="#2A323D" stroke="#525D6B" strokeWidth="1.5" />
                    <rect x="270" y="182" width="390" height="50" fill="url(#sqProdSteel)" />
                    <rect x="358" y="152" width="16" height="110" rx="3" fill="url(#sqProdSteel)" stroke="#8893A2" />
                    <rect x="378" y="152" width="16" height="110" rx="3" fill="url(#sqProdSteel)" stroke="#8893A2" />
                    <g stroke="rgba(255,255,255,0.4)" strokeWidth="1">
                      <line x1="376" y1="36" x2="376" y2="394" />
                      <line x1="170" y1="207" x2="620" y2="207" />
                      <circle cx="376" cy="207" r="30" fill="none" stroke="rgba(217,70,31,0.78)" strokeWidth="1.5" />
                      <circle cx="376" cy="207" r="46" fill="none" stroke="rgba(255,255,255,0.32)" strokeDasharray="3 4" />
                    </g>
                    <g transform="translate(575, 204)">
                      <circle cx="0" cy="0" r="92" fill="#181D24" stroke="rgba(255,255,255,0.72)" strokeWidth="1.5" />
                      <rect x="-78" y="-26" width="156" height="52" fill="url(#sqProdSteel)" />
                      <ellipse cx="-10" cy="0" rx="16" ry="60" fill="#6F7A88" stroke="#B6C0CC" strokeWidth="1.5" />
                      <ellipse cx="10" cy="0" rx="16" ry="60" fill="#515B67" stroke="#A6B0BD" strokeWidth="1.5" />
                    </g>
                    <line x1="406" y1="207" x2="483" y2="204" stroke="rgba(255,255,255,0.45)" strokeDasharray="3 3" />
                  </svg>
                )}

                <span className="pointer-events-none absolute start-3 top-3 h-4 w-4 border-s border-t border-white/40" />
                <span className="pointer-events-none absolute end-3 top-3 h-4 w-4 border-e border-t border-white/40" />

                <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-2 bg-[#0E1014]/88 px-4 py-2.5">
                  <div>
                    <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#FAF8F4]!">
                      <span className="text-[#F0643F]">{finding.siteName ?? "FIELD ZONE"}</span>
                      <span className="mx-1.5 text-white!/40">·</span>
                      <Bdi>{activeEvidence?.fileName ?? `${finding.code}_OPTICAL_FRAME`}</Bdi>
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#B6BAC2]">
                      {activeEvidence ? "MAG: 2.8X // ATTACHED FIELD EVIDENCE" : t("No photo attachment logged on source response.")}
                    </p>
                  </div>
                  <p className="font-mono text-[11px] text-[#B6BAC2] sq-tabular">
                    <Bdi>{formatEliteTimestamp(finding.raisedDate, lang)}</Bdi>
                  </p>
                </div>
              </div>
            </div>

            {evidenceItems.length > 0 ? (
              <ul className="mt-3 flex list-none flex-wrap gap-2 p-0 m-0">
                {evidenceItems.map((item, idx) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedEvIdx(idx)}
                      className={`inline-flex items-center gap-1.5 rounded-[5px] border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        idx === selectedEvIdx
                          ? "border-[#121519] bg-[#121519] text-[#FAF8F4]!"
                          : "border-[var(--sq-border)] bg-[var(--sq-surface-subtle)] text-[var(--sq-ink-800)] hover:border-[#121519]"
                      }`}
                    >
                      <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{item.fileName ?? t("Evidence")}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>

          {/* 02 // Traceability Chain */}
          <section className="sq-panel p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <GitBranch className="h-4 w-4 text-[var(--sq-ink-600)]" aria-hidden="true" />
                <h2 className="text-[14px] font-semibold text-[var(--sq-ink-950)]">
                  <bdi dir="ltr" className="font-mono text-[12px] font-normal text-[var(--sq-ink-500)]">02 //</bdi>{" "}
                  {t("Source inspection & question traceability")}
                </h2>
              </div>
              <span
                className={`rounded-[4px] border border-[var(--sq-border)] bg-[var(--sq-surface-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--sq-ink-700)] ${
                  lang === "ar" ? "font-sans" : "font-mono uppercase tracking-[0.06em]"
                }`}
              >
                {lang === "ar" ? "إخفاق امتثال" : "FAILED COMPLIANCE"}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
              {/* Node 1: Source Inspection (FIXED static-export query route!) */}
              <div className="flex items-center justify-between rounded-[5px] border border-[var(--sq-border)] bg-[var(--sq-surface-subtle)] px-3 py-2.5">
                <div className="min-w-0">
                  {finding.sourceInspectionCode && finding.sourceInspectionId ? (
                    <Link
                      href={`/hse/inspections/detail?inspectionId=${encodeURIComponent(finding.sourceInspectionId)}`}
                      className="inline-flex items-center gap-1 font-mono text-xs font-medium text-[var(--sq-ink-950)] hover:text-[#D9461F]"
                    >
                      <Code>{finding.sourceInspectionCode}</Code>
                      <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    </Link>
                  ) : (
                    <span className="font-mono text-xs font-medium text-[var(--sq-ink-900)]">—</span>
                  )}
                  <p className="mt-0.5 text-[11px] text-[var(--sq-ink-600)]">{t("Source Inspection")}</p>
                </div>
                <ChevronRight className="sq-rtl-mirror hidden h-3.5 w-3.5 shrink-0 text-[var(--sq-ink-400)] sm:block" aria-hidden="true" />
              </div>

              {/* Node 2: Form Revision */}
              <div className="flex items-center justify-between rounded-[5px] border border-[var(--sq-border)] bg-[var(--sq-surface-subtle)] px-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate font-mono text-xs font-medium text-[var(--sq-ink-950)]">
                    {finding.formRevision ? `Rev ${finding.formRevision}` : "—"}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--sq-ink-600)]">{lang === "ar" ? "إصدار النموذج" : "Checklist Rev"}</p>
                </div>
                <ChevronRight className="sq-rtl-mirror hidden h-3.5 w-3.5 shrink-0 text-[var(--sq-ink-400)] sm:block" aria-hidden="true" />
              </div>

              {/* Node 3: Section */}
              <div className="flex items-center justify-between rounded-[5px] border border-[var(--sq-border)] bg-[var(--sq-surface-subtle)] px-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-[var(--sq-ink-950)]">
                    {finding.sourceSectionEn ?? "—"}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--sq-ink-600)]">{t("Section:")}</p>
                </div>
                <ChevronRight className="sq-rtl-mirror hidden h-3.5 w-3.5 shrink-0 text-[var(--sq-ink-400)] sm:block" aria-hidden="true" />
              </div>

              {/* Node 4: Triggering Answer */}
              <div className="rounded-[5px] border border-[#F2C3B5] bg-[#FCEAE4]/70 px-3 py-2.5">
                <p className="truncate text-xs font-semibold text-[#B53717]">
                  {finding.sourceAnswer ?? "—"}
                </p>
                <p className="mt-0.5 text-[11px] text-[#8F3722]">{t("Recorded triggering answer:")}</p>
              </div>
            </div>

            {finding.sourceQuestionEn ? (
              <p className="mt-3 rounded-[5px] border border-[var(--sq-border)] bg-[var(--sq-surface-subtle)] px-3 py-2 text-xs text-[var(--sq-ink-900)]">
                <Code>{finding.sourceQuestionCode ?? ""}</Code> <span className="ms-1.5 font-medium">{finding.sourceQuestionEn}</span>
              </p>
            ) : null}
          </section>

          {/* 03 // Immutable Audit Ledger */}
          <section className="sq-panel p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sq-border)] pb-3">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-[var(--sq-ink-600)]" aria-hidden="true" />
                <h2 className="text-[14px] font-semibold text-[var(--sq-ink-950)]">
                  <bdi dir="ltr" className="font-mono text-[12px] font-normal text-[var(--sq-ink-500)]">03 //</bdi>{" "}
                  {t("Case activity & audit trail")}
                </h2>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-[4px] border border-[#B6E0D1] bg-[#E4F4EE] px-2 py-0.5 text-[11px] font-medium text-[#0F5D47] ${
                  lang === "ar" ? "font-sans" : "font-mono uppercase tracking-[0.06em]"
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#147A5E]" />
                {lang === "ar" ? "سجل موثق" : "IMMUTABLE LEDGER · VERIFIED"}
              </span>
            </div>

            {(finding.timeline ?? []).length === 0 ? (
              <p className="mt-3 text-xs text-[var(--sq-ink-600)]">{t("Initial finding creation logged.")}</p>
            ) : (
              <ol className="mt-3 list-none space-y-2.5 p-0 m-0">
                {(finding.timeline ?? []).map((entry) => (
                  <li
                    key={entry.id}
                    className="flex flex-col gap-1 border-b border-[var(--sq-surface-muted)] pb-2.5 last:border-b-0 last:pb-0 sm:flex-row sm:items-baseline sm:gap-3"
                  >
                    <Bdi className="w-[155px] shrink-0 font-mono text-xs font-medium text-[var(--sq-ink-700)] sq-tabular">
                      {formatEliteTimestamp(entry.at, lang)}
                    </Bdi>
                    <p className="text-xs text-[var(--sq-ink-900)]">
                      <span className="font-medium">{entry.actionEn ?? entry.note ?? "—"}</span>
                      {entry.actorName ? <span className="text-[var(--sq-ink-600)]"> — {entry.actorName}</span> : null}
                      {entry.actorRole ? (
                        <span className="text-[var(--sq-ink-600)]"> · {formatEnumLabel(entry.actorRole, lang)}</span>
                      ) : null}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        {/* Right Forensic Telemetry Rail */}
        <aside className="lg:col-span-4">
          <div className="overflow-hidden rounded-[6px] border border-[var(--sq-border)] bg-[var(--sq-surface)]">
            <ChronographSlaPanel
              dueDate={finding.dueDate}
              referenceDate={ctx.asOfDate}
              isClosed={isClosed}
              lang={lang}
            />

            {/* Ownership */}
            <div className="p-5">
              <h3 className="text-[13px] font-semibold text-[var(--sq-ink-950)]">
                {t("Ownership & SLA")}
              </h3>
              <div className="mt-3 flex items-center justify-between gap-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[5px] bg-[#14171D] font-mono text-[11px] font-medium text-[#FAF8F4]!">
                    {initialsOf(finding.ownerName)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-[var(--sq-ink-950)]">
                      {finding.ownerName ?? t("Unassigned")}
                    </p>
                    <p className="truncate text-[12px] text-[var(--sq-ink-600)]">{finding.siteName ?? "—"}</p>
                  </div>
                </div>
                <span className="shrink-0 rounded-[4px] border border-[var(--sq-border)] bg-[var(--sq-surface-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--sq-ink-700)]">
                  {finding.ownerName ? (lang === "ar" ? "مُعيّن" : "Assigned") : t("Unassigned")}
                </span>
              </div>
            </div>

            {/* Linked Corrective Actions */}
            <div className="border-t border-[var(--sq-border)] p-5">
              <h3 className="text-[13px] font-semibold text-[var(--sq-ink-950)]">
                {t("Linked Corrective Actions")}
              </h3>
              {finding.linkedActionIds.length === 0 ? (
                <div className="mt-2 space-y-2.5">
                  <p className="text-xs font-medium text-[var(--sq-ink-900)]">{t("No Corrective Action assigned yet")}</p>
                  <p className="text-xs text-[var(--sq-ink-600)]">
                    {t("Assign an action owner and an independent closure reviewer to track remediation.")}
                  </p>
                  {canCreateAction ? (
                    <button type="button" className="sq-btn-primary w-full justify-center" onClick={() => setDialogOpen(true)}>
                      <Plus className="h-3.5 w-3.5 text-[#D9461F]" aria-hidden="true" />
                      {t("Create Corrective Action")}
                    </button>
                  ) : null}
                </div>
              ) : (
                <ul className="mt-2.5 list-none space-y-2 p-0 m-0">
                  {finding.linkedActionIds.map((actionId, index) => (
                    <li key={actionId}>
                      <Link
                        href={`/hse/actions/detail?actionId=${encodeURIComponent(actionId)}`}
                        className="flex items-center justify-between rounded-[5px] border border-[var(--sq-border)] bg-[var(--sq-surface-subtle)] px-3 py-2.5 text-xs font-medium text-[var(--sq-ink-950)] transition-colors hover:border-[#14171D]"
                      >
                        <span>
                          {t("Open Corrective Action")} #{index + 1}
                        </span>
                        <ArrowUpRight className="h-3.5 w-3.5 text-[#D9461F]" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Dual-Signature 4-Eye Governance Lock */}
            <div className="border-t border-[var(--sq-border)] p-5">
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-[#0F5D47]" aria-hidden="true" />
                <h3
                  className={`text-[11px] font-semibold text-[var(--sq-ink-950)] ${
                    lang === "ar" ? "font-sans" : "font-mono uppercase tracking-[0.08em]"
                  }`}
                >
                  {lang === "ar" ? "قفل الحوكمة المزدوج" : "DUAL-SIGNATURE GOVERNANCE LOCK"}
                </h3>
              </div>
              <p className="mt-1 text-[12px] leading-relaxed text-[var(--sq-ink-600)]">
                {t("Governance rule: The Corrective Action Assignee and Closure Reviewer must be two separate people.")}
              </p>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <div className="rounded-[5px] border border-[var(--sq-border)] bg-[var(--sq-surface-subtle)] p-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-[var(--sq-ink-600)]">
                      {lang === "ar" ? "المُنفّذ" : "Assignee"}
                    </span>
                    <Check className="h-3 w-3 text-[#0F5D47]" aria-hidden="true" />
                  </div>
                  <p className="mt-1.5 truncate text-[13px] font-medium text-[var(--sq-ink-950)]">
                    {finding.ownerName ?? "—"}
                  </p>
                  <p className="mt-1 font-mono text-[10.5px] text-[var(--sq-ink-600)]">
                    <Bdi>{formatEliteTimestamp(finding.raisedDate, lang)}</Bdi>
                  </p>
                </div>

                <div className="rounded-[5px] border border-[var(--sq-border)] bg-[var(--sq-surface-subtle)] p-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-[var(--sq-ink-600)]">
                      {lang === "ar" ? "المراجع" : "Reviewer"}
                    </span>
                    <Lock className="h-3 w-3 text-[var(--sq-ink-600)]" aria-hidden="true" />
                  </div>
                  <span
                    className={`mt-1.5 inline-flex items-center gap-1 rounded-[4px] border border-[var(--sq-border)] bg-[var(--sq-surface)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--sq-ink-700)] ${
                      lang === "ar" ? "font-sans" : "font-mono uppercase"
                    }`}
                  >
                    <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                    {isClosed ? (lang === "ar" ? "مُعتمد" : "VERIFIED") : lang === "ar" ? "قيد المراجعة" : "PENDING"}
                  </span>
                  <p className="mt-1 text-[10.5px] text-[var(--sq-ink-600)]">
                    {lang === "ar" ? "فصل الصلاحيات" : "4-Eye Enforced"}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {dialogOpen ? (
        <CreateActionDialog
          ctx={ctx}
          finding={finding}
          people={people}
          onClose={() => setDialogOpen(false)}
        />
      ) : null}
    </div>
  )
}

function CreateActionDialog({
  ctx,
  finding,
  people,
  onClose,
}: {
  ctx: JourneyContext
  finding: FindingDetail
  people: Person[]
  onClose: () => void
}) {
  const t = useJourneyT()
  const [title, setTitle] = useState(finding.titleEn)
  const [scope, setScope] = useState("")
  const [priority, setPriority] = useState(finding.severity)
  const [assigneeId, setAssigneeId] = useState("")
  const [reviewerId, setReviewerId] = useState("")
  const [dueDate, setDueDate] = useState(finding.dueDate ?? "")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const candidates = useMemo(() => people.filter((person) => person.status !== "suspended"), [people])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [onClose])

  async function submit() {
    const next: Record<string, string> = {}
    if (!title.trim()) next.title = t("A title is required.")
    if (!scope.trim()) next.scope = t("A work scope and verification criteria are required.")
    if (!assigneeId) next.assignee = t("Choose the person who executes the work.")
    if (!reviewerId) next.reviewer = t("Choose an independent closure reviewer.")
    if (assigneeId && reviewerId && assigneeId === reviewerId) next.reviewer = t("Assignee and Closure Reviewer must be distinct people.")
    if (!dueDate) next.dueDate = t("A target closure date is required.")
    setFieldErrors(next)
    if (Object.keys(next).length > 0) return

    setSaving(true)
    setError(null)
    try {
      await createAction(
        { accessToken: ctx.accessToken, tenantId: ctx.tenant?.id },
        {
          findingId: finding.id,
          titleEn: title.trim(),
          scopeDescriptionEn: scope.trim(),
          priority,
          assigneeId,
          reviewerId,
          dueDate,
        },
      )
      ctx.reload()
      onClose()
    } catch (cause) {
      if (cause instanceof JourneyApiError && cause.code === "assignee_equals_reviewer") {
        setFieldErrors({ reviewer: t("Assignee and Closure Reviewer must be distinct people.") })
      } else if (cause instanceof JourneyApiError && cause.code === "due_date_in_past") {
        setFieldErrors({ dueDate: t("The target date cannot be in the past.") })
      } else {
        setError(cause instanceof JourneyApiError ? cause.message : t("The corrective action could not be created."))
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-[#0E1013]/55 p-4" role="presentation" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-action-title"
        className="w-full max-w-xl rounded-[8px] border border-[var(--sq-border-strong)] bg-[var(--sq-surface)] p-5 shadow-[0_12px_32px_rgba(14,16,19,0.16)]"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="create-action-title" className="text-base font-semibold text-[var(--sq-ink-950)]">
          {t("Create Corrective Action")}
        </h2>
        <p className="mt-1 text-xs text-[var(--sq-ink-600)]">
          {t("Governance rule: The Corrective Action Assignee and Closure Reviewer must be two separate people.")}
        </p>

        <div className="mt-4 space-y-3">
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Corrective Action Title")} *
            <input
              className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] bg-[var(--sq-surface)] px-2.5 py-1.5 text-sm text-[var(--sq-ink-950)]"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              aria-invalid={Boolean(fieldErrors.title)}
            />
            {fieldErrors.title ? <span className="mt-0.5 block text-[11px] text-[var(--sq-critical-ink)]">{fieldErrors.title}</span> : null}
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Corrective Work Scope & Verification Criteria")} *
            <textarea
              className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] bg-[var(--sq-surface)] px-2.5 py-1.5 text-sm text-[var(--sq-ink-950)]"
              rows={3}
              value={scope}
              onChange={(event) => setScope(event.target.value)}
              aria-invalid={Boolean(fieldErrors.scope)}
            />
            {fieldErrors.scope ? <span className="mt-0.5 block text-[11px] text-[var(--sq-critical-ink)]">{fieldErrors.scope}</span> : null}
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
              {t("Action Assignee (Executes Work)")} *
              <select
                className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] bg-[var(--sq-surface)] px-2.5 py-1.5 text-sm text-[var(--sq-ink-950)]"
                value={assigneeId}
                onChange={(event) => setAssigneeId(event.target.value)}
              >
                <option value="">{t("Select a person")}</option>
                {candidates.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </select>
              {fieldErrors.assignee ? <span className="mt-0.5 block text-[11px] text-[var(--sq-critical-ink)]">{fieldErrors.assignee}</span> : null}
            </label>
            <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
              {t("Independent Closure Reviewer")} *
              <select
                className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] bg-[var(--sq-surface)] px-2.5 py-1.5 text-sm text-[var(--sq-ink-950)]"
                value={reviewerId}
                onChange={(event) => setReviewerId(event.target.value)}
              >
                <option value="">{t("Select a person")}</option>
                {candidates.map((person) => (
                  <option key={person.id} value={person.id} disabled={person.id === assigneeId}>
                    {person.name}
                  </option>
                ))}
              </select>
              {fieldErrors.reviewer ? <span className="mt-0.5 block text-[11px] text-[var(--sq-critical-ink)]">{fieldErrors.reviewer}</span> : null}
            </label>
            <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
              {t("Priority")}
              <select
                className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] bg-[var(--sq-surface)] px-2.5 py-1.5 text-sm text-[var(--sq-ink-950)]"
                value={priority}
                onChange={(event) => setPriority(event.target.value)}
              >
                {SEVERITY_ORDER.map((value) => (
                  <option key={value} value={value}>
                    {t(value === "critical" ? "Critical" : value === "high" ? "High" : value === "medium" ? "Medium" : "Low")}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
              {t("Target Closure Due Date")}
              <input
                type="date"
                dir="ltr"
                className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] bg-[var(--sq-surface)] px-2.5 py-1.5 text-sm text-[var(--sq-ink-950)]"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
              />
              {fieldErrors.dueDate ? <span className="mt-0.5 block text-[11px] text-[var(--sq-critical-ink)]">{fieldErrors.dueDate}</span> : null}
            </label>
          </div>
        </div>

        {error ? <p className="mt-2 text-xs text-[var(--sq-critical-ink)]">{error}</p> : null}

        <div className="mt-5 flex items-center justify-end gap-2 border-t border-[var(--sq-border)] pt-3">
          <button type="button" className="sq-btn-secondary" onClick={onClose}>
            {t("Cancel")}
          </button>
          <button type="button" className="sq-btn-primary" onClick={submit} disabled={saving}>
            {saving ? t("Saving") : t("Create Corrective Action")}
          </button>
        </div>
      </div>
    </div>
  )
}
