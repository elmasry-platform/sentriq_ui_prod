"use client"

import { useEffect, useState } from "react"
import { Download } from "lucide-react"

import { Bdi, Code } from "@/components/sentriq/journey/Bdi"
import { JourneyShell, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { ErrorState, LoadingState } from "@/components/sentriq/states"
import {
  downloadReportCsv,
  getHseOverviewDashboard,
  getReportDefinitions,
  JourneyApiError,
  listSites,
  type CompanyHomeDashboard,
  type HseOverviewDashboard,
  type ReportDataset,
  type ReportDefinition,
  type Site,
} from "@/lib/sentriq/journey/api"
import { cachedCompanyHomeDashboard } from "@/lib/sentriq/journey/dashboard-cache"
import { useJourneyLang, useJourneyT } from "@/lib/sentriq/journey/i18n"
import { useJourneyHead } from "@/lib/sentriq/journey/i18n"
import { allowsForSite, CAPABILITY } from "@/lib/sentriq/journey/capabilities"

/**
 * S22 — HSE operational reports and CSV export.
 *
 * The denominators are printed, not implied: every metric shows its numerator,
 * denominator and rounding so a reader can check the number rather than trust it.
 * The export is the server's own file — UTF-8 with a BOM, tenant-scoped by
 * construction — and the success line names the row count and the file name the
 * server chose.
 */
export default function ReportsPage() {
  return (
    <JourneyShell title="HSE Operational Reports & CSV Export" subtitle="Every metric shows its numerator and denominator, and every export is scoped to this company.">
      {(ctx) => <ReportsScreen ctx={ctx} />}
    </JourneyShell>
  )
}

const DATASETS: Array<{ key: ReportDataset; label: string }> = [
  { key: "inspections", label: "Inspections" },
  { key: "findings", label: "Findings" },
  { key: "actions", label: "Corrective Actions" },
]

function ReportsScreen({ ctx }: { ctx: JourneyContext }) {
  const t = useJourneyT()
  const lang = useJourneyLang()
  const head = useJourneyHead()
  const [dataset, setDataset] = useState<ReportDataset>("inspections")
  const [siteId, setSiteId] = useState("")
  const [sites, setSites] = useState<Site[]>([])
  const [definitions, setDefinitions] = useState<ReportDefinition[]>([])
  const [home, setHome] = useState<CompanyHomeDashboard | null>(null)
  const [overview, setOverview] = useState<HseOverviewDashboard | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  const [exported, setExported] = useState<{ rows: number; fileName: string } | null>(null)

  useEffect(() => {
    if (!ctx.tenant) {
      setLoading(false)
      return
    }
    let active = true
    setLoading(true)
    Promise.all([
      listSites({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id, query: { limit: 100 } }),
      getReportDefinitions({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id }),
      cachedCompanyHomeDashboard({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id }),
      // Only the reference date comes from the overview, and it needs its own permission: a refusal there must not
      // close the reports screen to someone who may export.
      getHseOverviewDashboard({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id }).catch((cause) => {
        if (cause instanceof JourneyApiError && cause.status === 403) return null
        throw cause
      }),
    ])
      .then(([sitePage, definitionPage, homeResult, overviewResult]) => {
        if (!active) return
        setSites(sitePage.items ?? [])
        setDefinitions(definitionPage.items ?? [])
        setHome(homeResult)
        setOverview(overviewResult)
      })
      .catch((cause) => {
        if (!active) return
        setError(cause instanceof JourneyApiError ? cause.message : "reports_unavailable")
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [ctx.accessToken, ctx.tenant, ctx.reload])

  if (loading) return <LoadingState label={t("Loading")} />
  if (error) return <ErrorState title={t("The reports screen could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} />

  const rollups = (home?.siteRollups ?? []).filter((row) => !siteId || row.siteId === siteId)
  const mayExport = allowsForSite(ctx.capabilities, CAPABILITY.exportReports, siteId)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex items-center gap-1.5 text-xs text-[var(--sq-ink-600)]">
          {t("Dataset")}
          <select
            className="rounded-[5px] border border-[var(--sq-border-strong)] bg-[var(--sq-surface)] px-2 py-1.5 text-sm"
            value={dataset}
            onChange={(event) => {
              setDataset(event.target.value as ReportDataset)
              setExported(null)
              setExportError(null)
            }}
          >
            {DATASETS.map((entry) => (
              <option key={entry.key} value={entry.key}>
                {t(entry.label)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-xs text-[var(--sq-ink-600)]">
          {t("Site: All")}
          <select
            className="rounded-[5px] border border-[var(--sq-border-strong)] bg-[var(--sq-surface)] px-2 py-1.5 text-sm"
            value={siteId}
            onChange={(event) => {
              setSiteId(event.target.value)
              setExportError(null)
              setExported(null)
            }}
          >
            <option value="">{t("Site: All")}</option>
            {sites.map((site) => (
              <option key={site.id} value={site.id}>
                {site.name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="sq-btn-primary"
          disabled={exporting || !mayExport}
          onClick={async () => {
            if (!ctx.tenant || !mayExport) return
            setExporting(true)
            setExportError(null)
            setExported(null)
            try {
              const file = await downloadReportCsv(dataset, {
                accessToken: ctx.accessToken,
                tenantId: ctx.tenant.id,
                query: { siteId: siteId || undefined },
              })
              const url = URL.createObjectURL(file.blob)
              const anchor = document.createElement("a")
              anchor.href = url
              anchor.download = file.fileName
              document.body.appendChild(anchor)
              anchor.click()
              anchor.remove()
              URL.revokeObjectURL(url)
              // The server names the file; the row count comes from the response size
              // of the CSV it just sent, counted by lines minus the header.
              const text = await file.blob.text()
              const lines = text.split(/\r?\n/).filter((line) => line.trim() !== "")
              setExported({ rows: Math.max(0, lines.length - 1), fileName: file.fileName })
            } catch (cause) {
              setExportError(
                cause instanceof JourneyApiError && cause.status === 403
                  ? t("Your access envelope does not allow exporting.")
                  : cause instanceof JourneyApiError
                    ? cause.message
                    : t("The export failed."),
              )
            } finally {
              setExporting(false)
            }
          }}
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          {exporting ? t("Exporting") : t("Export CSV (Tenant-Scoped)")}
        </button>
        {!mayExport ? (
          <span className="text-[11px] text-[var(--sq-ink-600)]">{t("Your access envelope does not allow exporting.")}</span>
        ) : null}
      </div>

      {exported ? (
        <p className="rounded-[5px] border border-[var(--sq-success-border)] bg-[var(--sq-success-bg)] px-2 py-1.5 text-xs text-[var(--sq-success-ink)]">
          {exported.rows} {t("records")} · <Bdi>{exported.fileName}</Bdi>
        </p>
      ) : null}
      {exportError ? <p className="text-xs text-[var(--sq-critical-ink)]">{exportError}</p> : null}

      <section className="sq-panel p-4">
        <h2 className="text-sm font-semibold text-[var(--sq-ink-950)]">{t("Metric definitions")}</h2>
        <p className="mt-0.5 text-[11px] text-[var(--sq-ink-600)]">
          {t("Every figure below is computed server-side from the same rows the registers read.")}
        </p>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
                <tr className="bg-[var(--sq-surface-subtle)] text-[10px] uppercase tracking-wide text-[var(--sq-ink-600)]">
                  {head(["Metric", "Numerator", "Denominator", "Rounding", "Source"]).map((label) => (
                    <th key={label} className="px-2 py-1.5 text-start font-semibold">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
            <tbody className="divide-y divide-[var(--sq-border-subtle)]">
              {definitions.map((definition) => (
                <tr key={definition.metricKey}>
                  <td className="px-2 py-1.5 font-medium">{lang === "ar" ? (definition.labelAr ?? definition.labelEn) : definition.labelEn}</td>
                  <td className="px-2 py-1.5">{lang === "ar" ? (definition.numeratorAr ?? definition.numeratorEn) : definition.numeratorEn}</td>
                  <td className="px-2 py-1.5">{lang === "ar" ? (definition.denominatorAr ?? definition.denominatorEn) : definition.denominatorEn}</td>
                  <td className="px-2 py-1.5">{lang === "ar" ? (definition.roundingAr ?? definition.roundingEn) : definition.roundingEn}</td>
                  <td className="px-2 py-1.5 text-[var(--sq-ink-600)]">{definition.source}</td>
                </tr>
              ))}
              {definitions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-2 py-3 text-[var(--sq-ink-600)]">
                    {t("No metric definitions were published by the server.")}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      <section className="sq-panel overflow-hidden">
        <h2 className="border-b border-[var(--sq-border)] px-4 py-2.5 text-sm font-semibold text-[var(--sq-ink-950)]">{t("Multi-site rollup")}</h2>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
                <tr className="bg-[var(--sq-surface-subtle)] text-[11px] uppercase tracking-wide text-[var(--sq-ink-600)]">
                  {head(["Site", "Workforce", "Supervisor Cov.", "Cohort Completion", "Open Findings"]).map((label) => (
                    <th key={label} className="px-4 py-2 text-start font-semibold">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
            <tbody className="divide-y divide-[var(--sq-border-subtle)]">
              {rollups.map((row) => (
                <tr key={row.siteId}>
                  <td className="px-4 py-2">
                    <span className="font-medium">{row.name}</span> <Code>{row.code}</Code>
                  </td>
                  <td className="px-4 py-2 sq-tabular">{row.peopleCount}</td>
                  <td className="px-4 py-2 sq-tabular">{row.supervisorCoveragePct}%</td>
                  <td className="px-4 py-2 sq-tabular">{row.inspectionCompletionPct}%</td>
                  <td className="px-4 py-2 sq-tabular">{row.openFindingsCount}</td>
                </tr>
              ))}
              {rollups.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-4 text-xs text-[var(--sq-ink-600)]">
                    {t("No site has records in this scope yet.")}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      <section className="sq-panel p-4">
        <h2 className="text-sm font-semibold text-[var(--sq-ink-950)]">{t("Export contents")}</h2>
        <p className="mt-1 text-[11px] text-[var(--sq-ink-600)]">
          {t("The file is UTF-8 with a byte-order mark so Excel renders Arabic, comma separated, and scoped to this company and the site filter above.")}
        </p>
        <ul className="mt-2 grid grid-cols-1 gap-1 text-[11px] text-[var(--sq-ink-700)] sm:grid-cols-2">
          {(dataset === "actions"
            ? ["TenantCode", "ActionCode", "Title", "Priority", "Status", "Site", "Assignee", "IndependentReviewer", "SourceFinding", "SourceInspection", "DueDate"]
            : dataset === "findings"
              ? ["TenantCode", "FindingCode", "Title", "Severity", "Status", "Site", "Owner", "SourceInspection", "SourceQuestion", "RaisedDate", "DueDate"]
              : ["TenantCode", "InspectionCode", "Title", "FormCode", "FormRevision", "Site", "Inspector", "Status", "InDueStartedCohort", "Date"]
          ).map((column, index) => (
            <li key={column} className="flex items-center gap-1.5">
              <span className="sq-tabular text-[var(--sq-ink-500)]">{index + 1}.</span>
              <Code>{column}</Code>
            </li>
          ))}
        </ul>
        {overview ? (
          <p className="mt-2 text-[11px] text-[var(--sq-ink-600)]">
            {t("Reference date:")} <Bdi>{overview.asOfDate}</Bdi>
          </p>
        ) : null}
      </section>
    </div>
  )
}
