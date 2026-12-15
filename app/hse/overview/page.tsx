"use client"

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { AlertOctagon, ArrowRight } from "lucide-react"
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

import { Bdi, Code } from "@/components/sentriq/journey/Bdi"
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

/**
 * S09 — HSE Overview (anchor screen 2).
 *
 * Management decision support, never a register: an editorial attention line,
 * four hairline metrics, the five-stage traceability pipeline, an intervention
 * queue and two decision charts. Every figure is server-computed by
 * GET /v1/dashboard/hse-overview from the same rows the registers read.
 */
export default function HseOverviewPage() {
  return (
    <JourneyShell title="HSE overview" subtitle="Every record retains full traceability to the inspection and question that originated it">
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

  const narrative = useMemo(() => {
    if (!data) return null
    const delta = data.inspections.deltaFromTarget
    return {
      belowTarget: delta < 0,
      points: Math.abs(delta),
    }
  }, [data])

  if (loading) return <LoadingState label={t("Loading")} />
  if (error) return <ErrorState title={t("HSE overview could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} />
  if (!data) return <EmptyState title={t("No records in this company yet")} hint={t("Start an inspection to populate the overview.")} />

  const { inspections, findings, actions, pipeline, interventionQueue, charts } = data
  const metrics = [
    { label: t("Inspection completion"), value: `${inspections.cohortCompletionPct}%`, detail: `${inspections.cohortCompleted}/${inspections.cohortTotal}`, target: `${t("Target 90%")}` },
    { label: t("Open findings"), value: String(findings.open), detail: `${findings.criticalOpen} ${t("Critical")}`, target: null },
    { label: t("Overdue actions"), value: String(actions.overdue), detail: `${t("of")} ${actions.active}`, target: null },
    { label: t("Closure review queue"), value: String(actions.closureRequested), detail: t("Independent verification"), target: null },
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--sq-ink-600)]">
          <label className="flex items-center gap-1.5">
            {t("Filter by site")}
            <select
              className="rounded-[5px] border border-[var(--sq-border-strong)] bg-white px-2 py-1 text-sm"
              value={siteId}
              onChange={(event) => setSiteId(event.target.value)}
            >
              <option value="">{t("All sites")}</option>
              {sites.map((site) => (
                <option key={site.id} value={site.id}>
                  {site.name}
                </option>
              ))}
            </select>
          </label>
          <span className="flex items-center gap-1">
            {t("Reference date:")} <Bdi>{data.asOfDate}</Bdi>
          </span>
        </div>
        <Link className="sq-btn-primary" href="/hse/inspections/new">
          {t("Start inspection")}
        </Link>
      </div>

      <section className="sq-panel border-s-[3px] border-s-[var(--sq-coral-600)] p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--sq-coral-700)]">{t("Management attention needed")}</p>
        {narrative ? (
          <p className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm text-[var(--sq-ink-900)]">
            <span className="font-semibold">{t("Inspection completion")}</span>
            <span className="sq-tabular font-semibold text-[var(--sq-coral-700)]">
              {narrative.belowTarget ? "−" : "+"}
              {narrative.points} pts
            </span>
            <span className="text-[var(--sq-ink-600)]">{t("against target")}</span>
            <span className="font-semibold">{t("Overdue actions")}</span>
            <span className="sq-tabular font-semibold text-[var(--sq-coral-700)]">{actions.overdue}</span>
            <span className="text-[var(--sq-ink-600)]">
              {t("of")} {actions.active} {t("active")}
            </span>
          </p>
        ) : null}
      </section>

      <section className="grid grid-cols-2 gap-px overflow-hidden rounded-[8px] border border-[var(--sq-border)] bg-[var(--sq-border)] lg:grid-cols-4">
        {metrics.map((metric) => (
          <div key={metric.label} className="bg-white p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--sq-ink-600)]">{metric.label}</p>
            <p className="mt-1 text-2xl font-semibold text-[var(--sq-ink-950)] sq-tabular">{metric.value}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] text-[var(--sq-ink-600)]">
              <span className="sq-tabular">{metric.detail}</span>
              {metric.target ? <span>· {metric.target}</span> : null}
            </p>
          </div>
        ))}
      </section>

      <section className="sq-panel p-4">
        <header className="mb-3">
          <h2 className="text-sm font-semibold text-[var(--sq-ink-950)]">{t("Connected workflow pipeline")}</h2>
          <p className="text-[11px] text-[var(--sq-ink-600)]">{t("HSE workflow sequence")}</p>
        </header>
        <ol className="flex flex-wrap items-stretch gap-2" aria-label={t("HSE workflow sequence")}>
          {pipeline.stages.map((stage, index) => (
            <li key={stage.key} className="flex min-w-[9rem] flex-1 items-center gap-2">
              <div className="flex-1 rounded-[6px] border border-[var(--sq-border)] bg-[var(--sq-surface-subtle)] p-2.5">
                <p className="text-[11px] font-semibold text-[var(--sq-ink-600)]">
                  {index + 1}. {lang === "ar" ? (STAGE_AR[stage.key] ?? t(stageLabel(stage.key))) : t(stageLabel(stage.key))}
                </p>
                <p className="text-xl font-semibold sq-tabular text-[var(--sq-ink-950)]">{stage.count}</p>
              </div>
              {index < pipeline.stages.length - 1 ? (
                <ArrowRight className="sq-rtl-mirror h-4 w-4 shrink-0 text-[var(--sq-ink-400)]" aria-hidden="true" />
              ) : null}
            </li>
          ))}
        </ol>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="sq-panel p-4 lg:col-span-5">
          <header className="mb-2">
            <h2 className="text-sm font-semibold text-[var(--sq-ink-950)]">{t("Requires management intervention")}</h2>
            <p className="text-[11px] text-[var(--sq-ink-600)]">
              {t("Critical overdue findings and pending closure verifications prioritized by risk and days late.")}
            </p>
          </header>
          {interventionQueue.length === 0 ? (
            <p className="text-xs text-[var(--sq-ink-600)]">{t("Nothing requires management intervention in this window.")}</p>
          ) : (
            <ul className="divide-y divide-[var(--sq-border-subtle)]">
              {interventionQueue.map((item) => (
                <li key={`${item.type}-${item.code}`} className="flex items-start gap-2 py-2">
                  <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sq-critical-ink)]" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{item.title}</p>
                    <p className="flex items-center gap-2 text-[11px] text-[var(--sq-ink-600)]">
                      {item.code ? <Code>{item.code}</Code> : null}
                      <Bdi>{dueSentence(lang, item.dueBucket, item.daysUntilDue)}</Bdi>
                    </p>
                  </div>
                  <Link href={item.route} className="shrink-0 text-xs font-semibold text-[var(--sq-blue-700)] hover:underline">
                    {t("Open")}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="sq-panel p-4 lg:col-span-7">
          <h2 className="text-sm font-semibold text-[var(--sq-ink-950)]">{t("Findings raised vs. closed")}</h2>
          <p className="mb-2 text-[11px] text-[var(--sq-ink-600)]">{t("Weekly operational throughput (8-week trend)")}</p>
          <div className="h-48" role="img" aria-label={t("Line chart of findings raised versus closed")}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={charts.raisedVsClosed} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
                <CartesianGrid stroke="var(--sq-border-subtle)" strokeDasharray="3 3" />
                <XAxis dataKey="weekStart" tick={{ fontSize: 10 }} tickFormatter={(value: string) => value.slice(5)} />
                <YAxis tick={{ fontSize: 10 }} allowDecimals={false} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="raised" name={t("Raised")} stroke="var(--sq-coral-600)" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="closed" name={t("Closed")} stroke="var(--sq-blue-600)" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      <section className="sq-panel p-4">
        <h2 className="text-sm font-semibold text-[var(--sq-ink-950)]">{t("Inspection completion by site")}</h2>
        <p className="mb-2 text-[11px] text-[var(--sq-ink-600)]">{t("Due/started cohort completion against 90% operational target")}</p>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={charts.completionBySite} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
              <CartesianGrid stroke="var(--sq-border-subtle)" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-12} textAnchor="end" height={48} />
              <YAxis tick={{ fontSize: 10 }} domain={[0, 100]} unit="%" />
              <Tooltip formatter={(value) => `${String(value ?? "")}%`} />
              <Bar dataKey="pct" name={t("Inspection completion")} radius={[2, 2, 0, 0]} fill="var(--sq-blue-600)" />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-1 text-[11px] text-[var(--sq-ink-600)]">{t("Target 90%")}</p>
      </section>
    </div>
  )
}

/** Pipeline stage keys as the prototype names them. */
/**
 * The pipeline's stage boxes. The server names the stages of its own workflow, so the
 * screen maps every key it can send, in both languages; an unknown key prints itself.
 */
const STAGE_AR: Readonly<Record<string, string>> = {
  inspections: "التفتيش",
  findings: "الملاحظات المرصودة",
  actions: "الإجراءات التصحيحية",
  closure_requests: "طلبات الإغلاق",
  verified_closed: "مغلقة ومعتمدة",
  open: "مفتوحة",
  under_review: "قيد المراجعة",
  in_progress: "قيد التنفيذ",
  closure_requested: "طلب إغلاق",
  closed: "مغلقة",
}

/**
 * "Due today", "3 days overdue", "due in 5 days" — written here from the bucket the API
 * derives (overdue | today | in_days) plus the day count, so every client agrees on what
 * overdue means. A null bucket is "no due date", not a fall-through to English.
 */
function dueSentence(lang: "en" | "ar", bucket: string | null, daysUntilDue: number | null): string {
  if (!bucket) return lang === "ar" ? "بدون تاريخ استحقاق" : "No due date"
  const n = Math.abs(daysUntilDue ?? 0)
  if (bucket === "today") return lang === "ar" ? "مستحق اليوم" : "Due today"
  if (bucket === "overdue") {
    if (lang === "ar") return n === 1 ? "متأخر بيوم واحد" : `متأخر ${arDays(n)}`
    return n === 1 ? "1 day overdue" : `${n} days overdue`
  }
  if (lang === "ar") return n === 1 ? "مستحق غداً" : `مستحق خلال ${arDays(n)}`
  return n === 1 ? "Due in 1 day" : `Due in ${n} days`
}

/** Arabic counts days in its own shapes: one, two, a few (3-10), and many. */
function arDays(n: number): string {
  if (n === 1) return "يوم واحد"
  if (n === 2) return "يومين"
  if (n >= 3 && n <= 10) return `${n} أيام`
  return `${n} يوماً`
}

function stageLabel(key: string): string {
  switch (key) {
    case "inspections":
      return "1. Inspections"
    case "findings":
      return "2. Findings raised"
    case "actions":
      return "3. Corrective actions"
    case "closure_requests":
      return "4. Closure requests"
    case "verified_closed":
      return "5. Verified closed"
    default:
      return key
  }
}
