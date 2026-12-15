"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { AlertOctagon } from "lucide-react"

import { StatusBadge } from "@/components/sentriq/journey/Badges"
import { Bdi, Code } from "@/components/sentriq/journey/Bdi"
import { JourneyShell, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { EmptyState, ErrorState, LoadingState } from "@/components/sentriq/states"
import { getHseOverviewDashboard, JourneyApiError, listActions, listSites, type ActionSummary, type Site } from "@/lib/sentriq/journey/api"
import { useJourneyT } from "@/lib/sentriq/journey/i18n"
import { ACTION_LIFECYCLE, actionLifecycleIndex } from "@/lib/sentriq/journey/status"

/**
 * S20 — Corrective Actions Register.
 *
 * The origin chain renders <ACT> ← <FND> ← <INS>, so every action shows where it
 * came from. "My assigned / review queue" filters to actions where the acting
 * person is assignee or independent reviewer. Overdue rows carry the critical
 * token and an icon, never colour alone.
 */
export default function ActionsPage() {
  return (
    <JourneyShell title="Corrective Actions Register" subtitle="An action always separates the assignee from an independent closure reviewer.">
      {(ctx) => <ActionsScreen ctx={ctx} />}
    </JourneyShell>
  )
}

type Tab = "active" | "open" | "in_progress" | "closure_requested" | "closed"

const TAB_LABEL: Record<Tab, string> = {
  active: "Active",
  open: "Open",
  in_progress: "In progress",
  closure_requested: "Closure requested",
  closed: "Closed",
}

function ActionsScreen({ ctx }: { ctx: JourneyContext }) {
  const t = useJourneyT()
  const [tab, setTab] = useState<Tab>("active")
  const [mine, setMine] = useState(false)
  const [siteId, setSiteId] = useState("")
  const [query, setQuery] = useState("")
  const [sites, setSites] = useState<Site[]>([])
  const [rows, setRows] = useState<ActionSummary[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [cursors, setCursors] = useState<string[]>([])
  const [counts, setCounts] = useState<Record<Tab, number> | null>(null)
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
          active: dashboard.actions.active,
          open: dashboard.actions.open,
          in_progress: dashboard.actions.inProgress,
          closure_requested: dashboard.actions.closureRequested,
          closed: dashboard.actions.closed,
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
    listActions({
      accessToken: ctx.accessToken,
      tenantId: ctx.tenant.id,
      query: {
        status: tab === "active" ? undefined : tab,
        mine: mine ? "true" : undefined,
        siteId: siteId || undefined,
        q: query.trim() || undefined,
        cursor: cursor ?? undefined,
        limit: 25,
      },
    })
      .then((page) => {
        if (!active) return
        const items = page.items ?? []
        // "Active" means not closed, whatever the stored vocabulary calls the open steps.
        setRows(tab === "active" ? items.filter((row) => row.status !== "closed") : items)
        setNextCursor(page.nextCursor ?? null)
      })
      .catch((cause) => {
        if (!active) return
        setError(cause instanceof JourneyApiError ? cause.message : "actions_unavailable")
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [ctx.accessToken, ctx.tenant, tab, mine, siteId, query, cursor, ctx.reload])

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label={t("Corrective Actions Register")} className="flex flex-wrap items-center gap-1 rounded-[6px] border border-[var(--sq-border)] bg-white p-1">
          {(Object.keys(TAB_LABEL) as Tab[]).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              className={`rounded-[4px] px-2.5 py-1 text-xs font-semibold ${tab === key ? "bg-[var(--sq-navy-900)] text-white" : "text-[var(--sq-ink-700)] hover:bg-[var(--sq-surface-subtle)]"}`}
              onClick={() => {
                setCursors([])
                setTab(key)
              }}
            >
              {t(TAB_LABEL[key])}
              {counts ? <span className="ms-1 sq-tabular opacity-80">{counts[key]}</span> : null}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-1.5 text-xs text-[var(--sq-ink-700)]">
          <input
            type="checkbox"
            checked={mine}
            onChange={(event) => {
              setCursors([])
              setMine(event.target.checked)
            }}
          />
          {t("My assigned / review queue")}
        </label>

        <input
          type="search"
          className="w-52 rounded-[5px] border border-[var(--sq-border-strong)] bg-white px-2 py-1.5 text-sm"
          placeholder={t("Search ID, title, assignee...")}
          aria-label={t("Search ID, title, assignee...")}
          value={query}
          onChange={(event) => {
            setCursors([])
            setQuery(event.target.value)
          }}
        />
        <select
          className="rounded-[5px] border border-[var(--sq-border-strong)] bg-white px-2 py-1.5 text-sm"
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
        <ErrorState title={t("The corrective actions register could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} />
      ) : rows.length === 0 ? (
        <EmptyState title={t("No corrective actions match this filter")} hint={t("Clear the filters, or create an action from a finding.")} />
      ) : (
        <section className="sq-panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-[var(--sq-surface-subtle)] text-[11px] uppercase tracking-wide text-[var(--sq-ink-600)]">
                  <th className="px-4 py-2 text-start font-semibold">{t("ID & Corrective Action")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Origin Chain")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Site")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Assignee")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Independent Reviewer")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Lifecycle")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Due")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sq-border-subtle)]">
                {rows.map((action) => {
                  const overdue = action.dueDate ? new Date(action.dueDate).getTime() < Date.now() && action.status !== "closed" : false
                  const step = actionLifecycleIndex(action.status)
                  return (
                    <tr key={action.id} className={overdue ? "bg-[var(--sq-critical-bg)]" : undefined}>
                      <td className="px-4 py-2">
                        <Link href={`/hse/actions/detail?actionId=${action.id}`} className="font-medium text-[var(--sq-blue-700)] hover:underline">
                          {action.titleEn}
                        </Link>
                        <p className="text-[11px] text-[var(--sq-ink-600)]">
                          <Code>{action.code}</Code>
                        </p>
                      </td>
                      <td className="px-4 py-2">
                        <span className="flex flex-wrap items-center gap-1 text-[11px] text-[var(--sq-ink-600)]">
                          <Code>{action.code}</Code>
                          <span aria-hidden="true">←</span>
                          {action.sourceFindingCode ? <Code>{action.sourceFindingCode}</Code> : <span>—</span>}
                          <span aria-hidden="true">←</span>
                          {action.sourceInspectionCode ? <Code>{action.sourceInspectionCode}</Code> : <span>—</span>}
                        </span>
                      </td>
                      <td className="px-4 py-2">{action.siteName ?? "—"}</td>
                      <td className="px-4 py-2">{action.assigneeName ?? "—"}</td>
                      <td className="px-4 py-2">{action.reviewerName ?? "—"}</td>
                      <td className="px-4 py-2">
                        <div className="flex items-center gap-2">
                          <StatusBadge status={action.status} />
                          <span className="flex items-center gap-0.5" aria-hidden="true">
                            {ACTION_LIFECYCLE.map((lifecycleStep, index) => (
                              <span
                                key={lifecycleStep}
                                className={`h-1.5 w-3.5 rounded-[2px] ${index <= step ? "bg-[var(--sq-blue-600)]" : "bg-[var(--sq-border)]"}`}
                              />
                            ))}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-2">
                        <span className="flex items-center gap-1">
                          {overdue ? <AlertOctagon className="h-3.5 w-3.5 text-[var(--sq-critical-ink)]" aria-hidden="true" /> : null}
                          {action.dueDate ? <Bdi>{action.dueDate}</Bdi> : "—"}
                        </span>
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
