"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { PortalEmpty, PortalError, PortalLoading } from "@/components/portal/states"
import { friendlyErrorLang, usePortalLang, useT, type CopyKey } from "@/lib/portal/i18n"
import { getDashboard, type DashboardSummary } from "@/lib/portal/api"

const INSPECTION_ORDER = ["draft", "submitted", "in_review", "returned", "approved"] as const
const FINDING_ORDER = ["open", "action_created", "resolved"] as const
const ACTION_ORDER = ["open", "in_progress", "closure_requested", "closed"] as const
const PRIORITY_ORDER = ["critical", "high", "medium", "low"] as const

/** The counts in a fixed reading order, with any status the database knows and this screen does not appended. */
function ordered(counts: Record<string, number> | undefined, order: readonly string[]): { key: string; count: number }[] {
  const all = counts ?? {}
  const extra = Object.keys(all)
    .filter((k) => !order.includes(k))
    .sort()
  return [...order, ...extra].map((key) => ({ key, count: Number(all[key] ?? 0) }))
}

function knownKey(prefix: string, key: string, known: readonly string[]): CopyKey | null {
  return known.includes(key) ? (`${prefix}.${key}` as CopyKey) : null
}

/**
 * The company dashboard. Every figure here is one number the database counted for this caller: nothing on this
 * screen adds up rows the browser fetched, so a page of 50 rows can never pass for a company total, and two
 * people in the same company can see different totals because their own read policies differ.
 */
export function DashboardReal({ accessToken, tenantId }: { accessToken: string; tenantId: string }) {
  const t = useT()
  const lang = usePortalLang()
  const tokenRef = useRef(accessToken)
  tokenRef.current = accessToken

  const [data, setData] = useState<DashboardSummary | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    setError(null)
    getDashboard(tokenRef.current, tenantId)
      .then((d) => setData(d))
      .catch((e: unknown) => {
        setData(null)
        setError(friendlyErrorLang(lang, e))
      })
  }, [tenantId, lang])

  useEffect(() => {
    load()
  }, [load])

  const date = useMemo(
    () => (value: string | null) => (value ? new Date(value).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB") : "—"),
    [lang],
  )

  if (error) return <PortalError message={error} onRetry={load} />
  if (data === null) return <PortalLoading label={t("nav.dashboard")} />

  const inspections = ordered(data.inspectionsByStatus, INSPECTION_ORDER)
  const priorities = ordered(data.findingsByPriority, PRIORITY_ORDER)
  const actions = ordered(data.actionsByStatus, ACTION_ORDER)
  const bySite = [...data.findingsBySite].sort((a, b) => b.count - a.count)
  const max = (rows: { count: number }[]) => Math.max(1, ...rows.map((r) => r.count))
  const bar = (count: number, top: number) => `${Math.round((count / top) * 100)}%`

  const bars = (rows: { key: string; count: number }[], label: (key: string) => string, prefix: string) => {
    const top = max(rows)
    return (
      <ul className="dash-bars">
        {rows.map((r) => (
          <li key={r.key}>
            <span className="dash-bar-label">{label(r.key)}</span>
            <span className="dash-bar-track" aria-hidden="true">
              <span className={`dash-bar-fill ${prefix}-${r.key}`} style={{ width: bar(r.count, top) }} />
            </span>
            <span className="dash-bar-value">{r.count}</span>
          </li>
        ))}
      </ul>
    )
  }

  return (
    <div className="platform-stack">
      <div className="dash-stats">
        <div className="dash-stat">
          <span className="dash-stat-label">{t("dashboard.inspections")}</span>
          <span className="dash-stat-value">{data.inspectionsTotal}</span>
        </div>
        <div className="dash-stat">
          <span className="dash-stat-label">{t("dashboard.findings")}</span>
          <span className="dash-stat-value">{data.findingsTotal}</span>
        </div>
        <div className="dash-stat">
          <span className="dash-stat-label">{t("dashboard.actions")}</span>
          <span className="dash-stat-value">{data.actionsTotal}</span>
        </div>
        <div className={`dash-stat ${data.actionsOverdue > 0 ? "dash-stat-alert" : ""}`}>
          <span className="dash-stat-label">{t("dashboard.overdue")}</span>
          <span className="dash-stat-value">{data.actionsOverdue}</span>
        </div>
      </div>

      <div className="dash-grid">
        <div className="panel platform-panel">
          <div className="panel-header">
            <h2>{t("dashboard.inspectionsByStatus")}</h2>
          </div>
          {bars(
            inspections,
            (key) => (knownKey("inspections.status", key, INSPECTION_ORDER as readonly string[]) ? t(`inspections.status.${key}` as CopyKey) : key),
            "dash-istatus",
          )}
        </div>

        <div className="panel platform-panel">
          <div className="panel-header">
            <h2>{t("dashboard.findingsByPriority")}</h2>
          </div>
          {bars(priorities, (key) => (knownKey("priority", key, PRIORITY_ORDER as readonly string[]) ? t(`priority.${key}` as CopyKey) : key), "dash-priority")}
        </div>

        <div className="panel platform-panel">
          <div className="panel-header">
            <h2>{t("dashboard.findingsBySite")}</h2>
          </div>
          {bySite.length === 0 ? (
            <PortalEmpty title={t("dashboard.empty.title")} hint={t("dashboard.empty.hint")} />
          ) : (
            <ul className="dash-bars">
              {bySite.map((r) => (
                <li key={r.siteId ?? "none"}>
                  <span className="dash-bar-label">{r.site || t("dashboard.noSite")}</span>
                  <span className="dash-bar-track" aria-hidden="true">
                    <span className="dash-bar-fill dash-findings" style={{ width: bar(r.count, max(bySite)) }} />
                  </span>
                  <span className="dash-bar-value">{r.count}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="panel platform-panel">
          <div className="panel-header">
            <h2>{t("dashboard.actionsByState")}</h2>
          </div>
          {bars(actions, (key) => (knownKey("astatus", key, ACTION_ORDER as readonly string[]) ? t(`astatus.${key}` as CopyKey) : key), "dash-astatus")}
          {data.actionsOverdue > 0 ? (
            <p className="dash-note" role="status">
              {t("dashboard.overdueNote")}
            </p>
          ) : null}
        </div>
      </div>

      <div className="panel platform-panel">
        <div className="panel-header">
          <h2>{t("dashboard.recent")}</h2>
          <div className="platform-actions">
            <button type="button" className="button-outline" onClick={load}>
              {t("actions.refresh")}
            </button>
          </div>
        </div>
        {data.recentInspections.length === 0 ? (
          <PortalEmpty title={t("dashboard.recent.empty")} hint={t("dashboard.recent.hint")} />
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">{t("inspections.col.title")}</th>
                <th scope="col">{t("findings.col.site")}</th>
                <th scope="col">{t("dashboard.recent.inspector")}</th>
                <th scope="col">{t("findings.col.status")}</th>
                <th scope="col">{t("inspections.detail.submittedAt")}</th>
              </tr>
            </thead>
            <tbody>
              {data.recentInspections.map((r) => (
                <tr key={r.id}>
                  <td>{r.title}</td>
                  <td>{r.site || "—"}</td>
                  <td>{r.inspectorName || "—"}</td>
                  <td>
                    {knownKey("inspections.status", r.status, INSPECTION_ORDER as readonly string[]) ? (
                      <span className={`status-chip inspection-status-${r.status}`}>{t(`inspections.status.${r.status}` as CopyKey)}</span>
                    ) : (
                      r.status
                    )}
                  </td>
                  <td className="platform-muted">{date(r.submittedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
