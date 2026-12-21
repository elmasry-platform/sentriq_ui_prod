"use client"

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"

import { SeverityBadge, StatusBadge } from "@/components/sentriq/journey/Badges"
import { Bdi, Code } from "@/components/sentriq/journey/Bdi"
import { JourneyShell, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { EmptyState, ErrorState, LoadingState } from "@/components/sentriq/states"
import {
  getHseOverviewDashboard,
  JourneyApiError,
  listFindings,
  listSites,
  type FindingSummary,
  type Site,
} from "@/lib/sentriq/journey/api"
import { useJourneyT } from "@/lib/sentriq/journey/i18n"
import { statusLabel } from "@/lib/sentriq/journey/status"
import { useJourneyHead, useJourneyLang } from "@/lib/sentriq/journey/i18n"
import { SEVERITY_ORDER } from "@/lib/sentriq/journey/severity"

/**
 * S18 — Findings Register.
 *
 * Tab counts come from the server dashboard, not from the page of rows on
 * screen. The list endpoint filters one stored status at a time, so a tab asks
 * for its own status; rows stored under the older vocabulary (action_created,
 * resolved) still render with their own label under All, and the tab they belong
 * to is decided by findingBucket so nothing is invisible.
 */
export default function FindingsPage() {
  return (
    <JourneyShell title="Findings Register" subtitle="Every finding keeps its inspection, question and answer, so a case file can always be traced back.">
      {(ctx) => <FindingsScreen ctx={ctx} />}
    </JourneyShell>
  )
}

type Tab = "open" | "under_review" | "closed" | "all"

const TAB_STATUS: Record<Tab, string | undefined> = {
  open: "open",
  under_review: "under_review",
  closed: "closed",
  all: undefined,
}

const TAB_LABEL: Record<Tab, string> = {
  open: "Open",
  under_review: "Under review",
  closed: "Closed",
  all: "All",
}

function FindingsScreen({ ctx }: { ctx: JourneyContext }) {
  const t = useJourneyT()
  const head = useJourneyHead()
  const lang = useJourneyLang()
  const [tab, setTab] = useState<Tab>("open")
  const [severity, setSeverity] = useState("")
  const [siteId, setSiteId] = useState("")
  const [query, setQuery] = useState("")
  const [sites, setSites] = useState<Site[]>([])
  const [rows, setRows] = useState<FindingSummary[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [cursors, setCursors] = useState<string[]>([])
  const [counts, setCounts] = useState<{ open: number; underReview: number; closed: number; all: number } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const cursor = cursors.length > 0 ? cursors[cursors.length - 1] : null

  useEffect(() => {
    if (!ctx.tenant) return
    let active = true
    listSites({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id, query: { limit: 100 } })
      .then((page) => active && setSites(page.items ?? []))
      .catch(() => active && setSites([]))
    getHseOverviewDashboard({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id })
      .then((dashboard) => {
        if (!active) return
        setCounts({
          open: dashboard.findings.open,
          underReview: dashboard.findings.underReview,
          closed: dashboard.findings.closed,
          all: dashboard.findings.total,
        })
      })
      .catch(() => active && setCounts(null))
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
    listFindings({
      accessToken: ctx.accessToken,
      tenantId: ctx.tenant.id,
      query: {
        status: TAB_STATUS[tab],
        severity: severity || undefined,
        siteId: siteId || undefined,
        q: query.trim() || undefined,
        cursor: cursor ?? undefined,
        limit: 25,
      },
    })
      .then((page) => {
        if (!active) return
        setRows(page.items ?? [])
        setNextCursor(page.nextCursor ?? null)
      })
      .catch((cause) => {
        if (!active) return
        setError(cause instanceof JourneyApiError ? cause.message : "findings_unavailable")
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [ctx.accessToken, ctx.tenant, tab, severity, siteId, query, cursor, ctx.reload])

  const tabs = useMemo(
    () =>
      (["open", "under_review", "closed", "all"] as Tab[]).map((key) => ({
        key,
        label: TAB_LABEL[key],
        count:
          key === "open"
            ? counts?.open
            : key === "under_review"
              ? counts?.underReview
              : key === "closed"
                ? counts?.closed
                : counts?.all,
      })),
    [counts],
  )

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label={t("Findings Register")} className="flex flex-wrap items-center gap-1 rounded-[6px] border border-[var(--sq-border)] bg-[var(--sq-surface)] p-1">
          {tabs.map((entry) => (
            <button
              key={entry.key}
              type="button"
              role="tab"
              aria-selected={tab === entry.key}
              className={`rounded-[4px] px-2.5 py-1 text-xs font-semibold ${tab === entry.key ? "bg-[var(--sq-navy-900)] text-white!" : "text-[var(--sq-ink-700)] hover:bg-[var(--sq-surface-subtle)]"}`}
              onClick={() => {
                setCursors([])
                setTab(entry.key)
              }}
            >
              {lang === "ar" && TAB_STATUS[entry.key] ? (statusLabel(TAB_STATUS[entry.key])?.ar ?? entry.label) : t(entry.label)}
              {typeof entry.count === "number" ? <span className="ms-2 sq-tabular opacity-80">{entry.count}</span> : null}
            </button>
          ))}
        </div>

        <input
          type="search"
          className="w-56 rounded-[5px] border border-[var(--sq-border-strong)] bg-[var(--sq-surface)] px-2 py-1.5 text-sm"
          placeholder={t("Search ID, title, owner...")}
          aria-label={t("Search ID, title, owner...")}
          value={query}
          onChange={(event) => {
            setCursors([])
            setQuery(event.target.value)
          }}
        />
        <select
          className="rounded-[5px] border border-[var(--sq-border-strong)] bg-[var(--sq-surface)] px-2 py-1.5 text-sm"
          aria-label={t("Severity: All")}
          value={severity}
          onChange={(event) => {
            setCursors([])
            setSeverity(event.target.value)
          }}
        >
          <option value="">{t("Severity: All")}</option>
          {SEVERITY_ORDER.map((value) => (
            <option key={value} value={value}>
              {t(value === "critical" ? "Critical" : value === "high" ? "High" : value === "medium" ? "Medium" : "Low")}
            </option>
          ))}
        </select>
        <select
          className="rounded-[5px] border border-[var(--sq-border-strong)] bg-[var(--sq-surface)] px-2 py-1.5 text-sm"
          aria-label={t("Site: All")}
          value={siteId}
          onChange={(event) => {
            setCursors([])
            setSiteId(event.target.value)
          }}
        >
          <option value="">{t("Site: All")}</option>
          {sites.map((site) => (
            <option key={site.id} value={site.id}>
              {site.name}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingState label={t("Loading")} />
      ) : error ? (
        <ErrorState title={t("The findings register could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} />
      ) : rows.length === 0 ? (
        <EmptyState title={t("No findings match this filter")} hint={t("Clear the filters, or submit an inspection that flags an answer.")} />
      ) : (
        <section className="sq-panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-[var(--sq-surface-subtle)] text-[11px] uppercase tracking-wide text-[var(--sq-ink-600)]">
                  {head(["Finding", "Site", "Source Inspection", "Severity", "Status", "Linked Action", "Due / SLA"]).map((label) => (
                    <th key={label} className="px-4 py-2 text-start font-semibold">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sq-border-subtle)]">
                {rows.map((finding) => (
                  <tr key={finding.id}>
                    <td className="px-4 py-2">
                      <Link href={`/hse/findings/detail?findingId=${finding.id}`} className="font-medium text-[var(--sq-blue-700)] hover:underline">
                        {finding.titleEn}
                      </Link>
                      <p className="flex items-center gap-2 text-[11px] text-[var(--sq-ink-600)]">
                        <Code>{finding.code}</Code>
                        <span>
                          {t("Owner:")} {finding.ownerName ?? t("Unassigned")}
                        </span>
                      </p>
                    </td>
                    <td className="px-4 py-2">{finding.siteName ?? "—"}</td>
                    <td className="px-4 py-2">
                      {finding.sourceInspectionCode ? <Code>{finding.sourceInspectionCode}</Code> : "—"}
                    </td>
                    <td className="px-4 py-2">
                      <SeverityBadge severity={finding.severity} />
                    </td>
                    <td className="px-4 py-2">
                      <StatusBadge status={finding.status} />
                    </td>
                    <td className="px-4 py-2">
                      {finding.linkedActionIds.length > 0 ? (
                        <Link href={`/hse/actions/detail?actionId=${finding.linkedActionIds[0]}`} className="text-xs font-semibold text-[var(--sq-blue-700)] hover:underline">
                          {finding.linkedActionIds.length} {t("linked")}
                        </Link>
                      ) : (
                        <span className="text-[var(--sq-ink-500)]">—</span>
                      )}
                    </td>
                    <td className="px-4 py-2">{finding.dueDate ? <Bdi>{finding.dueDate}</Bdi> : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <footer className="flex items-center justify-between border-t border-[var(--sq-border)] px-4 py-2 text-xs text-[var(--sq-ink-600)]">
            <span>
              {rows.length} {t("records")}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="sq-btn-secondary"
                disabled={cursors.length === 0}
                onClick={() => setCursors((stack) => stack.slice(0, -1))}
              >
                {t("Previous")}
              </button>
              <button
                type="button"
                className="sq-btn-secondary"
                disabled={!nextCursor}
                onClick={() => nextCursor && setCursors((stack) => [...stack, nextCursor])}
              >
                {t("Next")}
              </button>
            </div>
          </footer>
        </section>
      )}
    </div>
  )
}
