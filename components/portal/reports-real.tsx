"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { PortalEmpty, PortalError, PortalLoading } from "@/components/portal/states"
import { friendlyErrorLang, usePortalLang, useT, type CopyKey } from "@/lib/portal/i18n"
import {
  getActionReport,
  getFindingReport,
  getReportCsv,
  select,
  type ActionReportRow,
  type FindingReportRow,
  type ReportFilters,
} from "@/lib/portal/api"
import type { DirectorySite } from "@/lib/portal/directory"

type Kind = "findings" | "actions"

const PRIORITIES = ["critical", "high", "medium", "low"] as const
const ACTION_STATES = ["open", "in_progress", "closure_requested", "closed"] as const

/** A date input is a calendar day in the reader's own timezone; the database compares instants. */
function dayStart(value: string): string | undefined {
  return value ? new Date(`${value}T00:00:00`).toISOString() : undefined
}
function dayEnd(value: string): string | undefined {
  return value ? new Date(`${value}T23:59:59.999`).toISOString() : undefined
}

/**
 * The two company reports. The rows come from the backend, filtered and ordered in the database, and the CSV
 * download is the same query in a file: the screen and the file can never disagree, and a person without the
 * read capability gets a refusal rather than an empty table that looks like a real zero.
 */
export function ReportsReal({ accessToken, tenantId }: { accessToken: string; tenantId: string }) {
  const t = useT()
  const lang = usePortalLang()
  const tokenRef = useRef(accessToken)
  tokenRef.current = accessToken

  const [kind, setKind] = useState<Kind>("findings")
  const [siteId, setSiteId] = useState("")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  /** What the last Apply sent. The inputs can change without a fetch; only Apply moves the report. */
  const [applied, setApplied] = useState<ReportFilters>({})

  const [sites, setSites] = useState<DirectorySite[]>([])
  const [findingRows, setFindingRows] = useState<FindingReportRow[] | null>(null)
  const [actionRows, setActionRows] = useState<ActionReportRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [downloading, setDownloading] = useState(false)
  const [note, setNote] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    select<DirectorySite[]>("v_sites", { workspaceId: `eq.${tenantId}`, select: "id,name,code,status" }, tokenRef.current)
      .then((list) => {
        if (live) setSites(Array.isArray(list) ? list : [])
      })
      .catch(() => {
        if (live) setSites([])
      })
    return () => {
      live = false
    }
  }, [tenantId])

  const load = useCallback(() => {
    setError(null)
    setNote(null)
    const run =
      kind === "findings"
        ? getFindingReport(tokenRef.current, tenantId, applied).then((rows) => {
            setFindingRows(Array.isArray(rows) ? rows : [])
            setActionRows(null)
          })
        : getActionReport(tokenRef.current, tenantId, applied).then((rows) => {
            setActionRows(Array.isArray(rows) ? rows : [])
            setFindingRows(null)
          })
    run.catch((e: unknown) => {
      setFindingRows(null)
      setActionRows(null)
      setError(friendlyErrorLang(lang, e))
    })
  }, [kind, tenantId, applied, lang])

  useEffect(() => {
    load()
  }, [load])

  const apply = () => {
    setApplied({ siteId: siteId || undefined, from: dayStart(from), to: dayEnd(to) })
  }

  const clear = () => {
    setSiteId("")
    setFrom("")
    setTo("")
    setApplied({})
  }

  const download = async () => {
    setDownloading(true)
    setNote(null)
    try {
      const { blob, filename } = await getReportCsv(tokenRef.current, kind, tenantId, applied)
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      setNote(t("reports.downloaded"))
    } catch (e) {
      setNote(null)
      setError(friendlyErrorLang(lang, e))
    } finally {
      setDownloading(false)
    }
  }

  const date = useMemo(
    () => (value: string | null) => (value ? new Date(value).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB") : "—"),
    [lang],
  )
  const priorityLabel = (p: string) => (PRIORITIES.includes(p as (typeof PRIORITIES)[number]) ? t(`priority.${p}` as CopyKey) : p)
  const actionLabel = (s: string) => (ACTION_STATES.includes(s as (typeof ACTION_STATES)[number]) ? t(`astatus.${s}` as CopyKey) : s)
  const findingLabel = (s: string) => t(`fstatus.${s}` as CopyKey)

  const rows = kind === "findings" ? findingRows : actionRows
  const count = rows ? rows.length : 0

  if (error) return <PortalError message={error} onRetry={load} />
  if (rows === null) return <PortalLoading label={t("nav.reports")} />

  return (
    <div className="platform-stack">
      {note ? <div className="inspection-alert">{note}</div> : null}

      <div className="panel platform-panel">
        <div className="panel-header">
          <h2>{t("reports.title")}</h2>
          <div className="platform-actions">
            <button type="button" className={`button-outline ${kind === "findings" ? "is-active" : ""}`} aria-pressed={kind === "findings"} onClick={() => setKind("findings")}>
              {t("reports.kind.findings")}
            </button>
            <button type="button" className={`button-outline ${kind === "actions" ? "is-active" : ""}`} aria-pressed={kind === "actions"} onClick={() => setKind("actions")}>
              {t("reports.kind.actions")}
            </button>
          </div>
        </div>

        <div className="report-filters">
          <label>
            {t("findings.col.site")}
            <select value={siteId} onChange={(e) => setSiteId(e.target.value)}>
              <option value="">{t("reports.allSites")}</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name || s.code || s.id}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("reports.from")}
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label>
            {t("reports.to")}
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
          <div className="platform-actions">
            <button type="button" className="button-primary" onClick={apply}>
              {t("reports.apply")}
            </button>
            <button type="button" className="button-outline" onClick={clear}>
              {t("reports.clear")}
            </button>
            <button type="button" className="button-outline" onClick={download} disabled={downloading}>
              {downloading ? t("reports.downloading") : t("reports.download")}
            </button>
          </div>
        </div>

        <p className="platform-muted" role="status">
          {t("reports.rows").replace("{count}", String(count))}
        </p>

        {count === 0 ? (
          <PortalEmpty title={t("reports.empty.title")} hint={t("reports.empty.hint")} />
        ) : kind === "findings" ? (
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">{t("findings.col.created")}</th>
                <th scope="col">{t("findings.col.site")}</th>
                <th scope="col">{t("reports.col.inspection")}</th>
                <th scope="col">{t("findings.col.title")}</th>
                <th scope="col">{t("findings.col.answer")}</th>
                <th scope="col">{t("findings.col.priority")}</th>
                <th scope="col">{t("findings.col.status")}</th>
              </tr>
            </thead>
            <tbody>
              {(findingRows ?? []).map((r) => (
                <tr key={r.id}>
                  <td className="platform-muted">{date(r.raisedAt)}</td>
                  <td>{r.site || "—"}</td>
                  <td>{r.inspectionTitle || "—"}</td>
                  <td>{r.title}</td>
                  <td className="platform-muted">{r.answer || "—"}</td>
                  <td>
                    <span className={`priority-chip priority-${r.priority}`}>{priorityLabel(r.priority)}</span>
                  </td>
                  <td>{findingLabel(r.status)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">{t("reports.col.opened")}</th>
                <th scope="col">{t("findings.col.site")}</th>
                <th scope="col">{t("reports.col.action")}</th>
                <th scope="col">{t("reports.col.owner")}</th>
                <th scope="col">{t("findings.col.priority")}</th>
                <th scope="col">{t("findings.col.status")}</th>
                <th scope="col">{t("reports.col.due")}</th>
                <th scope="col">{t("reports.col.overdue")}</th>
                <th scope="col">{t("reports.col.lastMoved")}</th>
              </tr>
            </thead>
            <tbody>
              {(actionRows ?? []).map((r) => (
                <tr key={r.id}>
                  <td className="platform-muted">{date(r.openedAt)}</td>
                  <td>{r.site || "—"}</td>
                  <td>{r.title}</td>
                  <td>{r.ownerName || "—"}</td>
                  <td>
                    <span className={`priority-chip priority-${r.priority}`}>{priorityLabel(r.priority)}</span>
                  </td>
                  <td>{actionLabel(r.status)}</td>
                  <td className="platform-muted">{date(r.dueAt)}</td>
                  <td>{r.overdue ? <span className="priority-chip priority-critical">{t("reports.overdueYes")}</span> : t("reports.overdueNo")}</td>
                  <td className="platform-muted">{date(r.lastMovedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
