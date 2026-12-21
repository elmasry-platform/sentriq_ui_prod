"use client"

import Link from "next/link"
import React, { useEffect, useMemo, useState } from "react"
import { ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, Plus } from "lucide-react"
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"

import { Bdi } from "@/components/sentriq/journey/Bdi"
import { JourneyShell, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { EmptyState, ErrorState, LoadingState } from "@/components/sentriq/states"
import {
  getHseOverviewDashboard,
  JourneyApiError,
  listSites,
  type HseOverviewDashboard,
  type Site,
} from "@/lib/sentriq/journey/api"
import { useJourneyLang, useJourneyT } from "@/lib/sentriq/journey/i18n"
import { formatEliteTimestamp } from "@/lib/sentriq/journey/elite-format"

export default function HseOverviewPage() {
  return (
    <JourneyShell
      title="HSE overview"
      subtitle="Every record retains full traceability to the inspection and question that originated it"
      hidePageHeading
      fullBleed
      calmChrome
    >
      {(ctx) => <HseOverviewScreen ctx={ctx} />}
    </JourneyShell>
  )
}

function HseOverviewScreen({ ctx }: { ctx: JourneyContext }) {
  const t = useJourneyT()
  const lang = useJourneyLang()
  const [siteId, setSiteId] = useState<string>("")
  const [sites, setSites] = useState<Site[]>([])
  const [data, setData] = useState<HseOverviewDashboard | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!ctx.tenant) return
    let active = true
    listSites({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id, query: { limit: 100 } })
      .then((page) => {
        if (active) setSites(page.items ?? [])
      })
      .catch(() => {
        if (active) setSites([])
      })
    return () => {
      active = false
    }
  }, [ctx.accessToken, ctx.tenant])

  useEffect(() => {
    if (!ctx.tenant) {
      setLoading(false)
      return
    }
    let active = true
    setLoading(true)
    setError(null)
    getHseOverviewDashboard({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id, query: { siteId: siteId || undefined } })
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
  }, [ctx.accessToken, ctx.tenant, siteId, ctx.reload])

  const pipelineCards = useMemo(() => {
    if (!data) return []
    const stages = data.pipeline.stages ?? []
    const findStage = (keys: string[]) => stages.find((s) => keys.includes(s.key))
    const openStage = findStage(["findings", "open"])
    const reviewStage = findStage(["closure_requests", "under_review", "closure_requested"])
    const closedStage = findStage(["verified_closed", "closed"])
    return [
      {
        key: "open",
        label: lang === "ar" ? "مفتوح" : "Open",
        count: openStage?.count ?? data.findings.open,
        dot: "bg-[#D9461F]",
        detail:
          data.interventionQueue
            .map((item) => item.code)
            .filter(Boolean)
            .slice(0, 3)
            .join(", ") || (lang === "ar" ? "لا توجد حالات مفتوحة" : "No open codes"),
      },
      {
        key: "review",
        label: lang === "ar" ? "قيد المراجعة" : "Under Review",
        count: reviewStage?.count ?? data.actions.closureRequested,
        dot: "bg-[#14171D]",
        detail: lang === "ar" ? "التحقق قيد الانتظار" : "Verification pending",
      },
      {
        key: "closed",
        label: lang === "ar" ? "مغلق ومعتمد" : "Verified Closed",
        count: closedStage?.count ?? 0,
        dot: "bg-[#147A5E]",
        detail: lang === "ar" ? "تم اعتماد الإغلاق" : "Verified closures",
      },
    ]
  }, [data, lang])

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
        <ErrorState title={t("HSE overview could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} />
      </div>
    )
  }
  if (!data) {
    return (
      <div className="p-6">
        <EmptyState title={t("No records in this company yet")} hint={t("Start an inspection to populate the overview.")} />
      </div>
    )
  }

  const { inspections, findings, actions, interventionQueue, charts } = data
  const DirArrow = lang === "ar" ? ArrowLeft : ArrowRight
  const topIntervention = interventionQueue[0]
  const targetDelta = inspections.cohortCompletionPct - 90
  const labelHeadingCls =
    lang === "ar"
      ? "text-[12px] font-semibold text-[#14171D]"
      : "font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#14171D]"
  const metaSubCls =
    lang === "ar"
      ? "text-[12px] text-[#7A756A]"
      : "font-mono text-[11.5px] text-[#7A756A]"

  return (
    <div className="w-full">
      {/* Light Architectural Sub-Header Controls */}
      <div className="border-b border-[#DDD7CA] bg-[#F5F2EB]">
        <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-3 px-5 py-2.5 sm:px-8 lg:px-10">
          <div className="flex flex-wrap items-center gap-3.5">
            <label className="flex items-center gap-2">
              <span className="sr-only">{t("Filter by site")}</span>
              <select
                className="h-8 rounded-[5px] border border-[#DDD7CA] bg-[#FAF8F4] px-3 text-[12.5px] font-medium text-[#14171D] focus:border-[#14171D] focus:outline-none"
                value={siteId}
                onChange={(event) => setSiteId(event.target.value)}
              >
                <option value="">
                  {t("All sites")} ({sites.length})
                </option>
                {sites.map((site) => (
                  <option key={site.id} value={site.id}>
                    {site.code} — {site.name}
                  </option>
                ))}
              </select>
            </label>
            <span className={`text-[12px] text-[#7A756A] ${lang === "ar" ? "" : "font-mono"}`}>
              <Bdi>{formatEliteTimestamp(data.asOfDate, lang)}</Bdi>
            </span>
          </div>

          <Link
            href="/hse/inspections/new"
            className="inline-flex h-8 items-center gap-1.5 rounded-[5px] bg-[#14171D] px-3.5 text-[12.5px] font-medium text-[#FAF8F4]! transition-colors hover:bg-[#232833]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t("Start inspection")}</span>
          </Link>
        </div>
      </div>

      {/* Main Warm Architectural Stone Canvas */}
      <div className="mx-auto max-w-[1320px] space-y-6 px-5 py-6 sm:px-8 lg:px-10 lg:py-7">
        <header>
          <h1 className="text-[24px] font-bold tracking-[-0.02em] text-[#14171D]">{t("HSE overview")}</h1>
        </header>

        {/* 4-Column Light Typographic KPI Strip */}
        <section className="grid grid-cols-2 gap-y-5 pt-1 lg:grid-cols-4">
          {/* KPI 1: Inspection Completion */}
          <div className="pe-6 lg:border-e lg:border-[#DDD7CA]">
            <p className="font-mono text-[42px] font-normal leading-none tracking-[-0.03em] tabular-nums text-[#14171D]">
              {inspections.cohortCompletionPct}%
            </p>
            <p className={`mt-3 ${labelHeadingCls}`}>
              {t("Inspection completion")}
            </p>
            <p className={`mt-1 flex items-center gap-1 ${metaSubCls}`}>
              {targetDelta < 0 ? (
                <ArrowDownRight className="h-3.5 w-3.5 shrink-0 text-[#D9461F]" aria-hidden="true" />
              ) : (
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#147A5E]" aria-hidden="true" />
              )}
              <span>
                <bdi dir="ltr">{targetDelta >= 0 ? `+${targetDelta}` : targetDelta}</bdi>{" "}
                {lang === "ar" ? "نقطة مقابل هدف 90%" : "pts vs 90% target"}
              </span>
            </p>
          </div>

          {/* KPI 2: Open Findings */}
          <Link
            href="/hse/findings"
            className="block px-0 transition-opacity hover:opacity-80 lg:border-e lg:border-[#DDD7CA] lg:px-7"
          >
            <p className="font-mono text-[42px] font-normal leading-none tracking-[-0.03em] tabular-nums text-[#14171D]">
              {String(findings.open).padStart(2, "0")}
            </p>
            <p className={`mt-3 ${labelHeadingCls}`}>
              {t("Open findings")}
            </p>
            <p className={`mt-1 flex items-center gap-1.5 ${metaSubCls}`}>
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${findings.criticalOpen > 0 ? "bg-[#D9461F]" : "bg-[#147A5E]"}`}
                aria-hidden="true"
              />
              <span>
                {findings.criticalOpen} {t("Critical")}
              </span>
            </p>
          </Link>

          {/* KPI 3: Overdue Actions */}
          <Link
            href="/hse/actions"
            className="block pe-6 transition-opacity hover:opacity-80 lg:border-e lg:border-[#DDD7CA] lg:px-7"
          >
            <p className="font-mono text-[42px] font-normal leading-none tracking-[-0.03em] tabular-nums text-[#14171D]">
              {String(actions.overdue).padStart(2, "0")}
            </p>
            <p className={`mt-3 ${labelHeadingCls}`}>
              {t("Overdue actions")}
            </p>
            <p className={`mt-1 truncate ${metaSubCls}`}>
              {topIntervention && actions.overdue > 0 ? (
                <>
                  {topIntervention.code ? <span className="font-mono"><Bdi>{topIntervention.code}</Bdi></span> : null}
                  {topIntervention.code ? " · " : ""}
                  <Bdi>{dueSentence(lang, topIntervention.dueBucket, topIntervention.daysUntilDue)}</Bdi>
                </>
              ) : (
                `${actions.overdue} ${t("of")} ${actions.active} ${t("active")}`
              )}
            </p>
          </Link>

          {/* KPI 4: Closure Review */}
          <Link href="/hse/actions" className="block px-0 transition-opacity hover:opacity-80 lg:ps-7">
            <p className="font-mono text-[42px] font-normal leading-none tracking-[-0.03em] tabular-nums text-[#14171D]">
              {String(actions.closureRequested).padStart(2, "0")}
            </p>
            <p className={`mt-3 ${labelHeadingCls}`}>
              {t("Closure review queue")}
            </p>
            <p className={`mt-1 ${metaSubCls}`}>
              {lang === "ar" ? "بانتظار التحقق" : "Pending verification"}
            </p>
          </Link>
        </section>

        {/* Closed-Loop Pipeline Card */}
        <section
          aria-label={t("HSE workflow sequence")}
          className="rounded-[6px] border border-[#DDD7CA] bg-[#FAF8F4] px-6 py-5"
        >
          <h2 className={labelHeadingCls}>
            {lang === "ar" ? "مسار الإغلاق المتكامل" : "CLOSED-LOOP PIPELINE"}
          </h2>

          <ol className="list-none m-0 p-0 mt-4 flex flex-col items-stretch gap-3 md:flex-row md:items-center md:gap-0">
            {pipelineCards.map((stage, index) => (
              <React.Fragment key={stage.key}>
                <li className="list-none m-0 flex-1 rounded-[5px] border border-[#E5E0D5] bg-[#FAF8F4] px-4 py-3">
                  <p className="flex items-center gap-2 text-[13px] font-semibold text-[#14171D]">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${stage.dot}`} aria-hidden="true" />
                    <span>{stage.label}</span>
                    <span className="text-[#9A9488]">·</span>
                    <span className="font-mono tabular-nums">{String(stage.count).padStart(2, "0")}</span>
                  </p>
                  <p className="mt-1 truncate ps-4 font-mono text-[11px] text-[#7A756A]">
                    <Bdi>{stage.detail}</Bdi>
                  </p>
                </li>
                {index < pipelineCards.length - 1 ? (
                  <li className="list-none m-0 hidden w-12 shrink-0 items-center justify-center md:flex" aria-hidden="true">
                    <div className="flex w-full items-center">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#C7C0B2]" />
                      <span className="h-px flex-1 bg-[#C7C0B2]" />
                      <DirArrow className="-ms-1 h-3.5 w-3.5 text-[#A7A091]" />
                    </div>
                  </li>
                ) : null}
              </React.Fragment>
            ))}
          </ol>
        </section>

        {/* Bottom 2-Column Workspace */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left 6 cols: Priority Intervention */}
          <section className="flex flex-col rounded-[6px] border border-[#DDD7CA] bg-[#FAF8F4] lg:col-span-6">
            <header className="px-6 py-5">
              <h2 className={labelHeadingCls}>
                {t("Requires management intervention")}
              </h2>
              <p className={`mt-1 ${metaSubCls}`}>
                {lang === "ar"
                  ? `${String(interventionQueue.length).padStart(2, "0")} عناصر · يتطلب استجابة`
                  : `${String(interventionQueue.length).padStart(2, "0")} Items · Response Required`}
              </p>
            </header>

            <div className="px-6 pb-6">
              {interventionQueue.length === 0 ? (
                <p className="border-t border-[#E8E3D9] py-6 text-[13px] text-[#7A756A]">
                  {t("Nothing requires management intervention in this window.")}
                </p>
              ) : (
                <ul className="list-none m-0 p-0 border-t border-[#E8E3D9]">
                  {interventionQueue.map((item) => {
                    const overdue = item.dueBucket === "overdue"
                    return (
                      <li key={`${item.type}-${item.code}`} className="list-none m-0 p-0 border-b border-[#E8E3D9]">
                        <Link
                          href={item.route}
                          className={`group flex items-center justify-between gap-4 border-s-[3px] py-4 ps-4 pe-1 transition-colors hover:bg-[#F4F0E8]/70 ${
                            overdue ? "border-s-[#D9461F]" : "border-s-[#C47D15]"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-[13.5px] font-medium text-[#14171D]">
                              {item.code ? (
                                <>
                                  <span className="font-mono text-[12.5px] font-semibold">
                                    <Bdi>{item.code}</Bdi>
                                  </span>
                                  <span className="mx-1.5 text-[#9A9488]">·</span>
                                </>
                              ) : null}
                              <span>{item.title}</span>
                            </p>
                            <p className="mt-1 font-mono text-[11.5px] text-[#7A756A]">
                              <Bdi>{dueSentence(lang, item.dueBucket, item.daysUntilDue)}</Bdi>
                              <span className="mx-1.5">·</span>
                              <span>{overdue ? t("Overdue") : t("High")}</span>
                            </p>
                          </div>
                          <DirArrow
                            className="h-4 w-4 shrink-0 text-[#7A756A] transition-transform group-hover:translate-x-0.5 group-hover:text-[#14171D] rtl:group-hover:-translate-x-0.5"
                            aria-hidden="true"
                          />
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </section>

          {/* Right 6 cols: Unified Charts Card */}
          <section className="flex flex-col rounded-[6px] border border-[#DDD7CA] bg-[#FAF8F4] lg:col-span-6">
            {/* Findings Velocity (8-Week) */}
            <div className="px-6 py-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className={labelHeadingCls}>
                  {t("Findings raised vs. closed")}
                </h2>
                <div className="flex items-center gap-4 text-[11.5px] text-[#5B564D]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#D9461F]" aria-hidden="true" />
                    <span>{t("Raised")}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#14171D]" aria-hidden="true" />
                    <span>{t("Closed")}</span>
                  </span>
                </div>
              </div>

              <div className="mt-4 h-44" role="img" aria-label={t("Line chart of findings raised versus closed")}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={charts.raisedVsClosed} margin={{ top: 8, right: 12, bottom: 0, left: -24 }}>
                    <CartesianGrid stroke="#E5E0D5" strokeDasharray="2 3" vertical={false} />
                    <XAxis
                      dataKey="weekStart"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 10, fill: "#7A756A" }}
                      tickFormatter={(value: string) => value.slice(5)}
                    />
                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "#7A756A" }} allowDecimals={false} />
                    <Tooltip />
                    <Line
                      type="linear"
                      dataKey="raised"
                      name={t("Raised")}
                      stroke="#D9461F"
                      strokeWidth={1.8}
                      dot={{ r: 3, fill: "#D9461F", stroke: "#FAF8F4", strokeWidth: 1.2 }}
                    />
                    <Line
                      type="linear"
                      dataKey="closed"
                      name={t("Closed")}
                      stroke="#14171D"
                      strokeWidth={1.8}
                      dot={{ r: 3, fill: "#14171D", stroke: "#FAF8F4", strokeWidth: 1.2 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="mx-6 border-t border-[#E8E3D9]" />

            {/* Site Completion vs 90% Target (Horizontal Bars) */}
            <div className="px-6 py-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className={labelHeadingCls}>
                  {t("Inspection completion by site")}
                </h2>
                <Link href="/hse/reports" className={`${lang === "ar" ? "text-[11.5px]" : "font-mono text-[10.5px]"} text-[#7A756A] transition-colors hover:text-[#14171D]`}>
                  {t("Reports")}
                </Link>
              </div>

              {charts.completionBySite.length === 0 ? (
                <p className="mt-4 text-[13px] text-[#7A756A]">{t("No site has records in this scope yet.")}</p>
              ) : (
                <div className="mt-4">
                  <div className="flex items-center">
                    <span className="w-[74px] shrink-0" />
                    <div className="relative h-5 flex-1">
                      <span
                        className={`absolute font-mono text-[10px] font-semibold uppercase tracking-[0.04em] text-[#D9461F] whitespace-nowrap ${
                          lang === "ar" ? "translate-x-1/2 font-sans tracking-normal" : "-translate-x-1/2"
                        }`}
                        style={{ insetInlineStart: "90%" }}
                      >
                        {t("Target 90%")}
                      </span>
                    </div>
                    <span className="w-[44px] shrink-0" />
                  </div>

                  <div className="relative mt-1 space-y-3">
                    <div className="pointer-events-none absolute inset-y-0 start-[74px] end-[44px]">
                      <div
                        className="absolute inset-y-0 z-10 border-s-[1.5px] border-dashed border-[#D9461F]/85"
                        style={{ insetInlineStart: "90%" }}
                      />
                    </div>

                    {charts.completionBySite.map((site) => {
                      const matchedSite = sites.find((s) => s.id === site.siteId)
                      return (
                        <div key={site.siteId ?? site.name} className="flex items-center">
                          <span title={site.name} className="w-[74px] shrink-0 truncate pe-2 font-mono text-[11.5px] text-[#5B564D]">
                            <Bdi>{matchedSite?.code ?? site.name}</Bdi>
                          </span>
                          <div className="relative h-[22px] flex-1 bg-[#EFECE5]">
                            <div
                              className="h-full bg-[#14171D] transition-all"
                              style={{ width: `${Math.min(100, Math.max(2, site.pct))}%` }}
                            />
                          </div>
                          <span className="w-[44px] shrink-0 ps-2.5 text-end font-mono text-[11.5px] font-semibold tabular-nums text-[#14171D]">
                            {site.pct}%
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}

function dueSentence(lang: "en" | "ar", bucket: string | null, daysUntilDue: number | null): string {
  if (!bucket) return lang === "ar" ? "بدون تاريخ استحقاق" : "No due date"
  const n = Math.abs(daysUntilDue ?? 0)
  if (bucket === "today") return lang === "ar" ? "مستحق اليوم" : "Due today"
  if (bucket === "overdue") {
    if (lang === "ar") return n === 1 ? "متأخر بيوم واحد" : `متأخر ${arDays(n)}`
    return n === 1 ? "1d overdue" : `${n}d overdue`
  }
  if (lang === "ar") return n === 1 ? "مستحق غداً" : `مستحق خلال ${arDays(n)}`
  return n === 1 ? "Due in 1d" : `Due in ${n}d`
}

function arDays(n: number): string {
  if (n === 1) return "يوم واحد"
  if (n === 2) return "يومين"
  if (n >= 3 && n <= 10) return `${n} أيام`
  return `${n} يوماً`
}
