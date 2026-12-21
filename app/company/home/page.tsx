"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { AlertTriangle, ArrowLeft, ArrowRight, Check, Circle, Plus } from "lucide-react"

import { Bdi, Code } from "@/components/sentriq/journey/Bdi"
import { TechnicalLabel } from "@/components/sentriq/journey/TechnicalLabel"
import { JourneyShell, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { EmptyState, ErrorState, LoadingState } from "@/components/sentriq/states"
import { createInvitation, JourneyApiError, type CompanyHomeDashboard } from "@/lib/sentriq/journey/api"
import { cachedCompanyHomeDashboard } from "@/lib/sentriq/journey/dashboard-cache"
import { formatEliteTimestamp, formatEnumLabel } from "@/lib/sentriq/journey/elite-format"
import { useJourneyHead, useJourneyLang, useJourneyT } from "@/lib/sentriq/journey/i18n"

/**
 * S02 — Company Home (anchor screen 1).
 *
 * A corporate control surface, not an HSE dashboard: setup readiness, structure
 * coverage, workspace posture and administration activity. Every number comes
 * from GET /v1/dashboard/company-home, computed server-side from the same rows
 * the registers read, so the client never recomputes a KPI from a page of data.
 */
/** What each readiness step counts, so its figure reads as a sentence rather than a bare number. */
const STEP_UNIT: Readonly<Record<string, { en: [string, string]; ar: [string, string, string, string] }>> = {
  sites: { en: ["site", "sites"], ar: ["موقع", "موقعين", "مواقع", "موقعاً"] },
  "org-units": { en: ["organizational unit", "organizational units"], ar: ["وحدة تنظيمية", "وحدتين تنظيميتين", "وحدات تنظيمية", "وحدة تنظيمية"] },
  people: { en: ["person", "people"], ar: ["فرد", "فردين", "أفراد", "فرداً"] },
  engagements: { en: ["engagement", "engagements"], ar: ["ارتباط", "ارتباطين", "ارتباطات", "ارتباطاً"] },
  forms: { en: ["form", "forms"], ar: ["نموذج", "نموذجين", "نماذج", "نموذجاً"] },
  access: { en: ["rule", "rules"], ar: ["قاعدة", "قاعدتين", "قواعد", "قاعدة"] },
}

function countLine(lang: "en" | "ar", key: string, count: number): string {
  const unit = STEP_UNIT[key]
  if (!unit) return String(count)
  if (lang === "en") return `${count} ${count === 1 ? unit.en[0] : unit.en[1]}`
  if (count === 1) return unit.ar[0]
  if (count === 2) return unit.ar[1]
  if (count >= 3 && count <= 10) return `${count} ${unit.ar[2]}`
  return `${count} ${unit.ar[3]}`
}

export default function CompanyHomePage() {
  return (
    <JourneyShell
      title="Company Home"
      subtitle="Corporate operational readiness, multi-site structure, contractor supervision coverage, and module governance."
      hidePageHeading
      fullBleed
    >
      {(ctx) => <CompanyHomeScreen ctx={ctx} />}
    </JourneyShell>
  )
}

function CompanyHomeScreen({ ctx }: { ctx: JourneyContext }) {
  const t = useJourneyT()
  const lang = useJourneyLang()
  const head = useJourneyHead()
  const [data, setData] = useState<CompanyHomeDashboard | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [inviteOpen, setInviteOpen] = useState(false)

  useEffect(() => {
    let active = true
    if (!ctx.tenant) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    cachedCompanyHomeDashboard({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id })
      .then((result) => {
        if (active) {
          setData(result)
          if (result.asOfDate) ctx.publishAsOfDate(result.asOfDate)
        }
      })
      .catch((cause) => {
        if (!active) return
        setError(cause instanceof JourneyApiError ? cause.message : "dashboard_unavailable")
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [ctx.accessToken, ctx.tenant, ctx.reload])

  if (loading) {
    return (
      <div className="p-6">
        <LoadingState label={t("Loading")} />
      </div>
    )
  }
  if (error) {
    return (
      <div className="p-6">
        <ErrorState title={t("Company Home could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} />
      </div>
    )
  }
  if (!data) {
    return (
      <div className="p-6">
        <EmptyState
          title={t("No company is active")}
          hint={t("Choose a tenant company in the top bar to see its readiness.")}
        />
      </div>
    )
  }

  const { readiness, siteRollups, entitlements, activity } = data
  const totals = siteRollups.reduce(
    (acc, row) => ({
      links: acc.links + row.orgUnitLinkCount,
      people: acc.people + row.peopleCount,
      findings: acc.findings + row.openFindingsCount,
    }),
    { links: 0, people: 0, findings: 0 },
  )

  const segmentTotal = Math.max(readiness.totalCount || 6, 1)
  const topologyNodes = siteRollups.slice(0, 3).map((row) => ({
    siteId: row.siteId,
    code: row.code,
    name: row.name,
    coverage: row.supervisorCoveragePct,
    warning: row.supervisorCoveragePct < 80 || row.openFindingsCount > 0,
  }))
  const DirArrow = lang === "ar" ? ArrowLeft : ArrowRight

  return (
    <div className="w-full">
      {/* Editorial Paper Header Band */}
      <section className="border-b border-[#DDD7CA] bg-[#FAF8F4] px-4 py-5 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-[1380px] flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <h1 className="truncate text-[24px] font-semibold leading-[1.2] tracking-[-0.02em] text-[#14171D]">
              {ctx.tenant ? (lang === "ar" && ctx.tenant.nameAr ? ctx.tenant.nameAr : ctx.tenant.name) : t("Company Home")}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12.5px] text-[#5B564D]">
              {ctx.tenant ? (
                <bdi
                  dir="ltr"
                  className="rounded-[4px] border border-[#DDD7CA] bg-[#F5F2EB] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#14171D]"
                >
                  {ctx.tenant.code}
                </bdi>
              ) : null}
              <span
                className={`inline-flex items-center gap-1.5 font-medium ${
                  ctx.tenant?.status === "active" ? "text-[#0F5D47]" : "text-[#B53717]"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    ctx.tenant?.status === "active" ? "bg-[#147A5E]" : "bg-[#D9461F]"
                  }`}
                  aria-hidden="true"
                />
                {t(ctx.tenant?.status === "active" ? "Active" : "Suspended")}
              </span>
              <span className="text-[#C9C1B2]">·</span>
              <span className="tabular-nums">
                {siteRollups.length} {lang === "ar" ? "مواقع" : siteRollups.length === 1 ? "site" : "sites"}
              </span>
              {data.asOfDate ? (
                <>
                  <span className="text-[#C9C1B2]">·</span>
                  <Bdi className="font-mono text-[11.5px] text-[#7A756A]">
                    {formatEliteTimestamp(data.asOfDate, lang)}
                  </Bdi>
                </>
              ) : null}
            </div>
          </div>

          <div className="w-full max-w-[340px]">
            <div className="mb-1.5 flex items-baseline justify-between gap-2 text-[12px]">
              <span className="font-medium text-[#3D424D]">{t("Setup readiness")}</span>
              <span className="font-mono text-[12px] font-medium sq-tabular text-[#14171D]">
                {readiness.completedCount}/{readiness.totalCount} · {readiness.percentage}%
              </span>
            </div>
            <div
              className="grid gap-1 rounded-[4px] border border-[#DDD7CA] bg-[#F2EFE8] p-1"
              style={{ gridTemplateColumns: `repeat(${segmentTotal}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: segmentTotal }).map((_, idx) => (
                <div
                  key={idx}
                  className={`h-2 rounded-[2px] ${idx < readiness.completedCount ? "bg-[#14171D]" : "bg-[#DDD7CA]"}`}
                />
              ))}
            </div>
            <div className="mt-1 flex items-center justify-between font-mono text-[10.5px] sq-tabular text-[#7A756A]">
              <span>0%</span>
              <span>50%</span>
              <span>100%</span>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setInviteOpen(true)}
              className="sq-btn-secondary"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t("Invite people")}</span>
            </button>
            <Link href="/hse/overview" className="sq-btn-primary">
              <span>{t("Open HSE workspace")}</span>
              <DirArrow className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1380px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="space-y-3 lg:col-span-7">
            <header className="px-0.5">
              <h2 className="text-[15px] font-semibold text-[#14171D]">
                {t("Setup readiness")}
              </h2>
              <p className="mt-0.5 text-[12.5px] text-[#7A756A]">
                {t("Complete remaining workforce and form readiness items so every site operates with full HSE coverage.")}
              </p>
            </header>

            <ol className="m-0 list-none space-y-2.5 p-0">
              {readiness.steps.map((step) => {
                const isGap = step.status === "action_needed"
                const isComplete = step.status === "complete"
                return (
                  <li
                    key={step.key}
                    className="m-0 list-none rounded-[6px] border border-[#DDD7CA] bg-[#FAF8F4] px-5 py-4 transition-colors hover:border-[#C9C1B2]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <span
                          className={`mt-0.5 font-mono text-[12.5px] font-medium sq-tabular ${
                            isGap ? "text-[#B53717]" : "text-[#7A756A]"
                          }`}
                        >
                          {String(step.number).padStart(2, "0")}
                        </span>
                        <div className="min-w-0">
                          <p className="text-[14.5px] font-semibold text-[#14171D]">
                            {lang === "ar" && step.titleAr ? step.titleAr : step.titleEn}
                          </p>
                          <p className="mt-0.5 text-[13px] leading-relaxed text-[#5B564D]">
                            {lang === "ar" ? (step.detailAr ?? step.detailEn ?? "") : (step.detailEn ?? "")}
                          </p>
                        </div>
                      </div>

                      {isComplete ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-[5px] border border-[#B6E0D1] bg-[#E4F4EE] px-2 py-0.5 text-[11.5px] font-medium text-[#0F5D47]">
                          <Check className="h-3 w-3" aria-hidden="true" />
                          {t("Complete")}
                        </span>
                      ) : isGap ? (
                        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-[5px] border border-[#F2C3B5] bg-[#FCEAE4] px-2 py-0.5 text-[11.5px] font-medium text-[#B53717]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#D9461F]" aria-hidden="true" />
                          {t("Action needed")}
                        </span>
                      ) : (
                        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-[5px] border border-[#DDD7CA] bg-[#ECE8DF] px-2 py-0.5 text-[11.5px] font-medium text-[#5B564D]">
                          <Circle className="h-2.5 w-2.5" aria-hidden="true" />
                          {t("In progress")}
                        </span>
                      )}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#E7E2D7] pt-3 ps-7">
                      <span className="text-[12px] sq-tabular text-[#7A756A]">
                        {typeof step.count === "number" ? countLine(lang, step.key, step.count) : "—"}
                      </span>
                      {step.route ? (
                        isGap ? (
                          <Link
                            href={step.route}
                            className="inline-flex h-8 items-center gap-1.5 rounded-[5px] bg-[#14171D] px-3 text-[12px] font-medium text-[#FAF8F4]! transition-colors hover:bg-[#232731]"
                          >
                            <span>{lang === "ar" ? (step.ctaAr ?? step.ctaEn ?? t("Open")) : (step.ctaEn ?? t("Open"))}</span>
                            <DirArrow className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        ) : (
                          <Link
                            href={step.route}
                            className="inline-flex items-center gap-1 text-[12px] font-medium text-[#5B564D] transition-colors hover:text-[#14171D]"
                          >
                            <span>{lang === "ar" ? (step.ctaAr ?? step.ctaEn ?? t("Open")) : (step.ctaEn ?? t("Open"))}</span>
                            <DirArrow className="h-3 w-3" aria-hidden="true" />
                          </Link>
                        )
                      ) : null}
                    </div>
                  </li>
                )
              })}
            </ol>
          </section>

          <div className="space-y-5 lg:col-span-5">
            <section className="rounded-[6px] border border-[#DDD7CA] bg-[#FAF8F4] p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-[14.5px] font-semibold text-[#14171D]">
                    {lang === "ar" ? "مخطط طوبولوجيا المواقع" : "Site Topology & Coverage"}
                  </h2>
                  <p className="mt-0.5 text-[12px] text-[#7A756A]">
                    {siteRollups.length} {lang === "ar" ? "منشآت نشطة" : "facility nodes"}
                  </p>
                </div>
                <Link
                  href="/company/sites"
                  className="text-[12.5px] font-medium text-[#3D424D] underline decoration-[#C9C1B2] underline-offset-4 hover:text-[#14171D]"
                >
                  {t("Manage sites")}
                </Link>
              </div>

              <div className="mt-4 rounded-[5px] border border-[#E7E2D7] bg-[#F5F2EB] p-2">
                {topologyNodes.length === 0 ? (
                  <div className="flex h-[220px] flex-col items-center justify-center text-center text-[13px] text-[#7A756A]">
                    <AlertTriangle className="mb-2 h-5 w-5 text-[#D9461F]" />
                    <p>{t("No operational sites configured yet")}</p>
                  </div>
                ) : (
                  <svg viewBox="0 0 460 265" className="h-[240px] w-full" role="img" aria-label="Site topology schematic">
                    <circle cx="220" cy="135" r="92" fill="none" stroke="#E2DDD2" strokeDasharray="3 4" strokeWidth="1" />
                    <circle cx="220" cy="135" r="40" fill="none" stroke="#E2DDD2" strokeWidth="1" />
                    {topologyNodes.length >= 2 ? (
                      <line x1="108" y1="68" x2="342" y2="128" stroke="#C9C1B2" strokeWidth="1.2" />
                    ) : null}
                    {topologyNodes.length >= 3 ? (
                      <>
                        <line x1="108" y1="68" x2="152" y2="210" stroke="#C9C1B2" strokeWidth="1.2" />
                        <line x1="152" y1="210" x2="342" y2="128" stroke="#C9C1B2" strokeWidth="1.2" />
                      </>
                    ) : null}
                    {topologyNodes.map((node, index) => {
                      const pos = [
                        { x: 108, y: 68 },
                        { x: 342, y: 128 },
                        { x: 152, y: 210 },
                      ][index]
                      const ring = node.warning ? "#D9461F" : "#147A5E"
                      const fill = node.warning ? "#FCEAE4" : "#E4F4EE"
                      return (
                        <g key={node.siteId} transform={`translate(${pos.x}, ${pos.y})`}>
                          {node.warning ? (
                            <circle r="35" fill="none" stroke="#D9461F" strokeWidth="1" strokeDasharray="4 3" opacity="0.65" />
                          ) : null}
                          <circle r="28" fill="#FAF8F4" stroke={ring} strokeWidth="2" />
                          <circle r="22" fill={fill} opacity="0.55" />
                          <text y="-3" textAnchor="middle" className="fill-[#14171D] font-mono text-[10.5px] font-semibold">
                            {node.code}
                          </text>
                          <text y="11" textAnchor="middle" className="font-mono text-[9px] font-medium" fill={ring}>
                            {node.coverage}%
                          </text>
                          <text
                            x={0}
                            y={48}
                            textAnchor="middle"
                            className="fill-[#3D424D] text-[10.5px] font-medium"
                          >
                            {node.name.slice(0, 22)}
                          </text>
                        </g>
                      )
                    })}
                  </svg>
                )}
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11.5px] text-[#5B564D]">
                {topologyNodes.map((node) => (
                  <span key={node.siteId} className="inline-flex items-center gap-1.5">
                    <span className={`h-2 w-2 rounded-[2px] ${node.warning ? "bg-[#D9461F]" : "bg-[#147A5E]"}`} />
                    <bdi dir="ltr" className="font-mono font-medium text-[#14171D]">
                      {node.code}
                    </bdi>
                    <span className={`sq-tabular ${node.warning ? "font-medium text-[#B53717]" : "text-[#0F5D47]"}`}>
                      {node.coverage}%
                    </span>
                  </span>
                ))}
              </div>
            </section>

            <section className="rounded-[6px] border border-[#DDD7CA] bg-[#FAF8F4] p-5">
              <h2 className="text-[14.5px] font-semibold text-[#14171D]">
                {t("Enabled Workspaces")}
              </h2>
              <p className="mt-0.5 text-[12px] text-[#7A756A]">
                {lang === "ar" ? "تغطية خدمات المنصة ودورة الصلاحية" : "Platform service coverage & lifecycle"}
              </p>

              <ul className="m-0 mt-4 list-none space-y-4 p-0">
                {entitlements.map((module) => {
                  const pct = Math.min(100, Math.max(12, Math.round((module.durationDays / 365) * 100)))
                  const enabled = module.state === "enabled"
                  return (
                    <li key={module.id} className="m-0 list-none space-y-1.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-[13.5px] font-medium text-[#14171D]">
                          <TechnicalLabel name={module.name} nameAr={module.nameAr} fallbackKey={module.moduleKey} secondary={false} />
                        </p>
                        <bdi dir="ltr" className="font-mono text-[12.5px] font-medium sq-tabular text-[#14171D]">
                          {module.durationDays}d
                        </bdi>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-[2px] bg-[#ECE8DF]">
                        <div
                          className={`h-full rounded-[2px] ${enabled ? "bg-[#147A5E]" : "bg-[#C47D15]"}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11.5px] text-[#7A756A]">
                        <span>
                          {module.expiresDate ? `${t("Expires")} ${formatEliteTimestamp(module.expiresDate, lang)}` : t("Active")}
                        </span>
                        <span>
                          {t(module.state === "enabled" ? "Enabled" : module.state === "planned" ? "Planned" : "Disabled")}
                        </span>
                      </div>
                    </li>
                  )
                })}
                {entitlements.length === 0 ? (
                  <li className="list-none text-[12.5px] text-[#7A756A]">{t("No module is enabled for this company.")}</li>
                ) : null}
              </ul>

              <div className="mt-4 rounded-[5px] border border-[#E7E2D7] bg-[#F5F2EB] px-3 py-2.5">
                <p className="text-[12px] leading-relaxed text-[#5B564D]">
                  {t("Closure reviews are assigned separately from assignees.")}
                </p>
              </div>
            </section>
          </div>
        </div>

        <section className="overflow-hidden rounded-[6px] border border-[#DDD7CA] bg-[#FAF8F4]">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDD7CA] px-5 py-3.5">
            <h2 className="text-[14.5px] font-semibold text-[#14171D]">
              {t("Sites and structure")}
            </h2>
            <Link
              href="/company/sites"
              className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#3D424D] hover:text-[#14171D]"
            >
              {t("Manage sites")}
              <DirArrow className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </header>
          {siteRollups.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title={t("No operational sites configured yet")}
                hint={t("Add the first site to start tracking coverage.")}
                action={
                  <Link className="sq-btn-primary" href="/company/sites">
                    {t("Manage sites")}
                  </Link>
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="sq-table">
                <thead>
                  <tr>
                    {head(["Site", "Org unit links", "People", "Supervisor coverage", "Open findings"]).map((label) => (
                      <th key={label}>{label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {siteRollups.map((site) => (
                    <tr key={site.siteId}>
                      <td>
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-[#14171D]">{site.name}</span>
                          <Code>{site.code}</Code>
                        </div>
                      </td>
                      <td className="font-mono sq-tabular">{site.orgUnitLinkCount}</td>
                      <td className="font-mono sq-tabular">{site.peopleCount}</td>
                      <td className="sq-tabular">
                        <span className={`font-mono font-medium ${site.supervisorCoveragePct < 80 ? "text-[#B53717]" : "text-[#0F5D47]"}`}>
                          {site.supervisorCoveragePct}%
                        </span>
                        <span className="ms-1.5 text-[11.5px] text-[#7A756A]">{t("Per-site engagement ratio")}</span>
                      </td>
                      <td className="font-mono sq-tabular">
                        <span className={site.openFindingsCount > 0 ? "font-medium text-[#B53717]" : "text-[#5B564D]"}>
                          {site.openFindingsCount}
                        </span>
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-[#F5F2EB] font-medium text-[#14171D]">
                    <td className="text-[12px] font-semibold">{t("total")}</td>
                    <td className="font-mono sq-tabular">{totals.links}</td>
                    <td className="font-mono sq-tabular">{totals.people}</td>
                    <td className="text-[#7A756A]">—</td>
                    <td className="font-mono sq-tabular">{totals.findings}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="overflow-hidden rounded-[6px] border border-[#DDD7CA] bg-[#FAF8F4]">
          <header className="flex items-center justify-between border-b border-[#DDD7CA] px-5 py-3.5">
            <h2 className="text-[14.5px] font-semibold text-[#14171D]">
              {t("Recent activity")}
            </h2>
            <Link
              href="/hse/actions"
              className="text-[12.5px] font-medium text-[#3D424D] hover:text-[#14171D]"
            >
              {t("View actions")}
            </Link>
          </header>
          <div className="p-5">
            {activity.length === 0 ? (
              <p className="text-[13px] text-[#7A756A]">
                {t("Nothing has happened in this company yet. Setup work will appear here as it is recorded.")}
              </p>
            ) : (
              <ul className="m-0 list-none divide-y divide-[#E7E2D7] p-0">
                {activity.map((entry) => (
                  <li key={entry.id} className="m-0 flex list-none items-start gap-3 py-3 first:pt-0 last:pb-0">
                    {entry.actorInitials ? (
                      <span
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-[#DDD7CA] bg-[#F5F2EB] font-mono text-[10.5px] font-medium text-[#14171D]"
                        title={entry.actorName ?? undefined}
                      >
                        {entry.actorInitials}
                      </span>
                    ) : null}
                    <div className="min-w-0 flex-1">
                      <p className="text-[13.5px] text-[#14171D]">
                        {lang === "ar" && entry.summaryAr ? entry.summaryAr : entry.summaryEn}
                      </p>
                      <p className="mt-0.5 font-mono text-[11.5px] text-[#7A756A]">
                        <Bdi>{formatEliteTimestamp(entry.timestamp, lang)}</Bdi>
                      </p>
                    </div>
                    {entry.targetRoute ? (
                      <Link
                        href={entry.targetRoute}
                        className="shrink-0 text-[12px] font-medium text-[#B53717] hover:underline"
                      >
                        {t("Open")}
                      </Link>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      {inviteOpen ? <InviteMemberDialog ctx={ctx} onClose={() => setInviteOpen(false)} /> : null}
    </div>
  )
}

function InviteMemberDialog({ ctx, onClose }: { ctx: JourneyContext; onClose: () => void }) {
  const t = useJourneyT()
  const lang = useJourneyLang()
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [role, setRole] = useState("inspector")
  const [siteId, setSiteId] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const canInvite = ctx.allows("manageCompanyAccess")

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[#0E1013]/55 p-4" role="presentation" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="invite-title"
        className="w-full max-w-md rounded-[8px] border border-[#C9C1B2] bg-[#FAF8F4] p-6 shadow-[0_12px_32px_rgba(14,16,19,0.14)]"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="invite-title" className="text-[16px] font-semibold text-[#14171D]">
          {t("Invite Company Member (Simulated)")}
        </h2>
        <p className="mt-1 text-[13px] text-[#5B564D]">
          {t("No email is sent in this phase: the invitation is recorded and can be accepted from the invitations list.")}
        </p>

        {!canInvite ? (
          <p className="mt-3 rounded-[5px] border border-[#F2C3B5] bg-[#FCEAE4] p-2.5 text-[12px] text-[#9A2E12]">
            {t("Your access envelope does not allow issuing invitations.")}
          </p>
        ) : null}

        <form
          className="mt-4 space-y-3.5"
          onSubmit={async (event) => {
            event.preventDefault()
            setError(null)
            if (!name.trim() || !email.trim()) {
              setError(t("Full Name and Corporate Email are required."))
              return
            }
            setSaving(true)
            try {
              await createInvitation({ accessToken: ctx.accessToken, tenantId: ctx.tenant?.id }, {
                recipientName: name.trim(),
                email: email.trim(),
                roleLabel: role,
                siteScope: siteId || null,
              })
              ctx.reload()
              onClose()
            } catch (cause) {
              setError(cause instanceof JourneyApiError ? cause.message : t("The invitation could not be recorded."))
            } finally {
              setSaving(false)
            }
          }}
        >
          <label className="block text-[12.5px] font-medium text-[#3D424D]">
            {t("Full Name")}
            <input
              className="sq-input mt-1"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t("e.g. Kareem Mansour")}
              required
            />
          </label>
          <label className="block text-[12.5px] font-medium text-[#3D424D]">
            {t("Corporate Email")}
            <input
              type="email"
              dir="ltr"
              className="sq-input mt-1"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <label className="block text-[12.5px] font-medium text-[#3D424D]">
            {t("Role Assignment")}
            <select
              className="sq-select mt-1 w-full"
              value={role}
              onChange={(event) => setRole(event.target.value)}
            >
              {["company_admin", "hse_reviewer", "supervisor", "inspector", "worker"].map((option) => (
                <option key={option} value={option}>
                  {formatEnumLabel(option, lang)}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-[12.5px] font-medium text-[#3D424D]">
            {t("Primary Site Scope")}
            <input
              className="sq-input mt-1"
              value={siteId}
              onChange={(event) => setSiteId(event.target.value)}
              placeholder={t("Optional site")}
            />
          </label>

          {error ? <p className="text-[12.5px] text-[#B53717]">{error}</p> : null}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button type="button" className="sq-btn-secondary" onClick={onClose}>
              {t("Cancel")}
            </button>
            <button type="submit" className="sq-btn-primary" disabled={saving || !canInvite}>
              {saving ? t("Saving") : t("Record Simulated Invitation")}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
