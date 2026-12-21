"use client"

import Link from "next/link"
import { useEffect, useState } from "react"

import { StatusBadge } from "@/components/sentriq/journey/Badges"
import { Bdi, Code } from "@/components/sentriq/journey/Bdi"
import { JourneyShell, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { EmptyState, ErrorState, LoadingState } from "@/components/sentriq/states"
import {
  getHseOverviewDashboard,
  JourneyApiError,
  listInspections,
  listSites,
  type InspectionSummary,
  type Site,
} from "@/lib/sentriq/journey/api"
import { useJourneyT } from "@/lib/sentriq/journey/i18n"
import { statusLabel } from "@/lib/sentriq/journey/status"
import { useJourneyHead, useJourneyLang } from "@/lib/sentriq/journey/i18n"
import { inspectionBucket } from "@/lib/sentriq/journey/status"

/**
 * S14 — Inspections Register.
 *
 * Tabs are All / Completed / In progress / Queued with counts from the server
 * dashboard. The list endpoint filters one stored status at a time, so a tab
 * asks for its own status and legacy rows (draft, submitted, in_review,
 * returned, approved) keep their own label under All, where inspectionBucket
 * decides which tab they belong to.
 */
export default function InspectionsPage() {
  return (
    <JourneyShell title="Inspections Register" subtitle="Every submitted inspection is immutable and keeps the form revision it was executed against.">
      {(ctx) => <InspectionsScreen ctx={ctx} />}
    </JourneyShell>
  )
}

type Tab = "all" | "completed" | "in_progress" | "queued"

const TAB_LABEL: Record<Tab, string> = {
  all: "All",
  completed: "Completed",
  in_progress: "In progress",
  queued: "Queued",
}

/** The tab's own status for its Arabic label. The filter above sends several stored statuses per tab, which is not a
 * label; these are the single statuses the badge table already translates. */
const TAB_LABEL_STATUS: Record<Tab, string | null> = {
  all: null,
  completed: "completed",
  in_progress: "in_progress",
  queued: "queued",
}

const TAB_STATUS: Record<Tab, string | undefined> = {
  all: undefined,
  // The list filters on the statuses the database stores, not on the tab's own label: submitted and approved are
  // completed on the wire, in_review and returned are back in the field, and a draft never started. Sending the labels
  // (completed / in_progress / queued) answered 400 validation_failed, so every tab except All could not load.
  completed: "submitted,approved",
  in_progress: "in_review,returned",
  queued: "draft",
}

function InspectionsScreen({ ctx }: { ctx: JourneyContext }) {
  const t = useJourneyT()
  const lang = useJourneyLang()
  const head = useJourneyHead()
  const [tab, setTab] = useState<Tab>("all")
  const [siteId, setSiteId] = useState("")
  const [query, setQuery] = useState("")
  const [sites, setSites] = useState<Site[]>([])
  const [rows, setRows] = useState<InspectionSummary[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [cursors, setCursors] = useState<string[]>([])
  const [counts, setCounts] = useState<{ all: number; completed: number; in_progress: number; queued: number } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const canStart = ctx.allows("startInspection")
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
          all: dashboard.inspections.total,
          completed: dashboard.inspections.completed,
          in_progress: dashboard.inspections.inProgress,
          queued: dashboard.inspections.queued,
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
    listInspections({
      accessToken: ctx.accessToken,
      tenantId: ctx.tenant.id,
      query: {
        status: TAB_STATUS[tab],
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
        setError(cause instanceof JourneyApiError ? cause.message : "inspections_unavailable")
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [ctx.accessToken, ctx.tenant, tab, siteId, query, cursor, ctx.reload])

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label={t("Inspections Register")} className="flex flex-wrap items-center gap-1 rounded-[6px] border border-[var(--sq-border)] bg-[var(--sq-surface)] p-1">
            {(Object.keys(TAB_LABEL) as Tab[]).map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                className={`rounded-[4px] px-2.5 py-1 text-xs font-semibold ${tab === key ? "bg-[var(--sq-navy-900)] text-white!" : "text-[var(--sq-ink-700)] hover:bg-[var(--sq-surface-subtle)]"}`}
                onClick={() => {
                  setCursors([])
                  setTab(key)
                }}
              >
                {lang === "ar" && TAB_LABEL_STATUS[key] ? (statusLabel(TAB_LABEL_STATUS[key])?.ar ?? t(TAB_LABEL[key])) : t(TAB_LABEL[key])}
                {counts ? <span className="ms-2 sq-tabular opacity-80">{counts[key]}</span> : null}
              </button>
            ))}
          </div>
          <input
            type="search"
            className="w-52 rounded-[5px] border border-[var(--sq-border-strong)] bg-[var(--sq-surface)] px-2 py-1.5 text-sm"
            placeholder={t("Search ID, title, inspector...")}
            aria-label={t("Search ID, title, inspector...")}
            value={query}
            onChange={(event) => {
              setCursors([])
              setQuery(event.target.value)
            }}
          />
          <select
            className="rounded-[5px] border border-[var(--sq-border-strong)] bg-[var(--sq-surface)] px-2 py-1.5 text-sm"
            aria-label={t("All sites")}
            value={siteId}
            onChange={(event) => {
              setCursors([])
              setSiteId(event.target.value)
            }}
          >
            <option value="">{t("All sites")}</option>
            {sites.map((site) => (
              <option key={site.id} value={site.id}>
                {site.name}
              </option>
            ))}
          </select>
        </div>
        {canStart ? (
          <Link className="sq-btn-primary" href="/hse/inspections/new">
            {t("Start Inspection")}
          </Link>
        ) : (
          <span className="text-xs text-[var(--sq-ink-600)]">{t("Your access envelope does not allow starting inspections.")}</span>
        )}
      </div>

      {loading ? (
        <LoadingState label={t("Loading")} />
      ) : error ? (
        <ErrorState title={t("The inspections register could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} />
      ) : rows.length === 0 ? (
        <EmptyState title={t("No inspections match this filter")} hint={t("Clear the filters, or start an inspection from a published form.")} />
      ) : (
        <section className="sq-panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-[var(--sq-surface-subtle)] text-[11px] uppercase tracking-wide text-[var(--sq-ink-600)]">
                  {head(["Inspection & Source Form", "Site", "Inspector", "Status", "Date", "Action"]).map((label) => (
                    <th key={label} className="px-4 py-2 text-start font-semibold">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sq-border-subtle)]">
                {rows.map((inspection) => {
                  const bucket = inspectionBucket(inspection.status)
                  const inField = bucket === "in_progress" || bucket === "queued"
                  return (
                    <tr key={inspection.id}>
                      <td className="px-4 py-2">
                        <Link
                          href={`/hse/inspections/detail?inspectionId=${inspection.id}`}
                          className="font-medium text-[var(--sq-blue-700)] hover:underline"
                        >
                          {inspection.titleEn}
                        </Link>
                        <p className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--sq-ink-600)]">
                          <Code>{inspection.code}</Code>
                          {inspection.formCode ? (
                            <span>
                              {inspection.formCode} · Rev {inspection.formRevision ?? "—"}
                            </span>
                          ) : null}
                        </p>
                      </td>
                      <td className="px-4 py-2">{inspection.siteName ?? "—"}</td>
                      <td className="px-4 py-2">{inspection.inspectorName ?? "—"}</td>
                      <td className="px-4 py-2">
                        <StatusBadge status={inspection.status} />
                      </td>
                      <td className="px-4 py-2">
                        <Bdi>{inspection.completedDate ?? inspection.scheduledDate ?? "—"}</Bdi>
                      </td>
                      <td className="px-4 py-2">
                        {inField && canStart ? (
                          <Link
                            href={`/hse/inspections/runner?inspectionId=${inspection.id}`}
                            className="text-xs font-semibold text-[var(--sq-blue-700)] hover:underline"
                          >
                            {t("Open Runner")}
                          </Link>
                        ) : (
                          <Link
                            href={`/hse/inspections/detail?inspectionId=${inspection.id}`}
                            className="text-xs font-semibold text-[var(--sq-blue-700)] hover:underline"
                          >
                            {t("View Record")}
                          </Link>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <footer className="flex items-center justify-between border-t border-[var(--sq-border)] px-4 py-2 text-xs text-[var(--sq-ink-600)]">
            <span>
              {rows.length} {t("records")}
            </span>
            <div className="flex items-center gap-2">
              <button type="button" className="sq-btn-secondary" disabled={cursors.length === 0} onClick={() => setCursors((stack) => stack.slice(0, -1))}>
                {t("Previous")}
              </button>
              <button type="button" className="sq-btn-secondary" disabled={!nextCursor} onClick={() => nextCursor && setCursors((stack) => [...stack, nextCursor])}>
                {t("Next")}
              </button>
            </div>
          </footer>
        </section>
      )}
    </div>
  )
}
