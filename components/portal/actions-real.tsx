"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { PortalEmpty, PortalError, PortalLoading } from "@/components/portal/states"
import { friendlyErrorLang, usePortalLang, useT } from "@/lib/portal/i18n"
import {
  addActionComment,
  authorize,
  getActionUpdates,
  getActions,
  select,
  updateAction,
  type ActionRow,
  type ActionUpdateRow,
} from "@/lib/portal/api"
import { memberNameMap, siteLabel, siteNameMap, type DirectoryMember, type DirectorySite } from "@/lib/portal/directory"
import { mayWorkActionByOwner, resolveActionCloseAccess, resolveActionWorkAccess } from "@/lib/portal/actions-gate"
import type { PortalRole } from "@/lib/portal/identity"

/**
 * The corrective actions register: what was assigned, to whom, by when, and where each one stands.
 * The moves are the ones the database guard allows, offered only to the people it allows them to:
 * the owner starts the work and asks for closure, the reviewer closes it after review.
 */
export function ActionsReal({ accessToken, tenantId, membershipId, userId }: { accessToken: string; tenantId: string; membershipId: string | null; userId: string; role?: PortalRole }) {
  const t = useT()
  const lang = usePortalLang()
  const tokenRef = useRef(accessToken)
  tokenRef.current = accessToken

  const [rows, setRows] = useState<ActionRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState("")
  const [mineOnly, setMineOnly] = useState(false)
  const [sites, setSites] = useState<DirectorySite[]>([])
  const [members, setMembers] = useState<DirectoryMember[]>([])
  const [note, setNote] = useState<string | null>(null)

  const [openId, setOpenId] = useState<string | null>(null)
  const [history, setHistory] = useState<ActionUpdateRow[] | null>(null)
  const [comment, setComment] = useState("")
  const [busy, setBusy] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)

  const load = useCallback(() => {
    setError(null)
    getActions(tokenRef.current, tenantId, {
      status: statusFilter || undefined,
      mine: mineOnly ? "true" : undefined,
      limit: 100,
    })
      .then((list) => setRows(Array.isArray(list) ? list : []))
      .catch((e: unknown) => {
        setRows([])
        setError(friendlyErrorLang(lang, e))
      })
  }, [tenantId, statusFilter, mineOnly, lang])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    let live = true
    select<DirectorySite[]>("v_sites", { workspaceId: `eq.${tenantId}`, select: "id,name,code,status" }, tokenRef.current)
      .then((list) => {
        if (live) setSites(Array.isArray(list) ? list : [])
      })
      .catch(() => {
        if (live) setSites([])
      })
    select<DirectoryMember[]>(
      "v_memberships",
      { workspaceId: `eq.${tenantId}`, status: "eq.active", select: "id,membershipId,role,status,displayName,email" },
      tokenRef.current,
    )
      .then((list) => {
        if (live) setMembers(Array.isArray(list) ? list : [])
      })
      .catch(() => {
        if (live) setMembers([])
      })
    return () => {
      live = false
    }
  }, [tenantId])

  const siteNames = useMemo(() => siteNameMap(sites), [sites])
  const memberNames = useMemo(() => memberNameMap(members), [members])
  const open = useMemo(() => (rows ?? []).find((r) => r.id === openId) ?? null, [rows, openId])
  const [mayClose, setMayClose] = useState(false)
  const openIdValue = open?.id
  const openSiteId = open?.siteId
  const openStatus = open?.status
  // The database guard needs the assignee match AND hse.actions.update_assigned at the site, so the
  // owner's moves are offered only when both hold; anything else would be a button that always fails.
  const isOwner = useMemo(
    () => mayWorkActionByOwner(open?.ownerMembershipId, membershipId, open?.ownerId, userId),
    [open, membershipId, userId],
  )
  const [mayWork, setMayWork] = useState(false)
  useEffect(() => {
    if (!openIdValue || !isOwner) {
      setMayWork(false)
      return
    }
    let cancelled = false
    setMayWork(false)
    resolveActionWorkAccess(authorize, accessToken, tenantId, openSiteId).then((allowed) => {
      if (!cancelled) setMayWork(allowed)
    })
    return () => {
      cancelled = true
    }
  }, [accessToken, tenantId, openIdValue, openSiteId, isOwner])
  useEffect(() => {
    if (!openIdValue || openStatus !== "closure_requested") {
      setMayClose(false)
      return
    }
    let cancelled = false
    setMayClose(false)
    resolveActionCloseAccess(authorize, accessToken, tenantId, openSiteId).then((allowed) => {
      if (!cancelled) setMayClose(allowed)
    })
    return () => {
      cancelled = true
    }
  }, [accessToken, tenantId, openIdValue, openSiteId, openStatus])

  const openDetail = useCallback(
    (row: ActionRow) => {
      setOpenId(row.id)
      setHistory(null)
      setComment("")
      setDetailError(null)
      getActionUpdates(tokenRef.current, tenantId, row.id)
        .then((list) => setHistory(Array.isArray(list) ? list : []))
        .catch(() => setHistory([]))
    },
    [tenantId],
  )

  const move = async (to: string) => {
    if (!open) return
    setBusy(true)
    setDetailError(null)
    try {
      await updateAction(tokenRef.current, open.id, { tenantId, expectedRevision: open.revision, status: to })
      setNote(t("actions.moved", { status: t(`astatus.${to}` as never) }))
      load()
      getActionUpdates(tokenRef.current, tenantId, open.id)
        .then((list) => setHistory(Array.isArray(list) ? list : []))
        .catch(() => setHistory([]))
    } catch (e) {
      setDetailError(friendlyErrorLang(lang, e))
    } finally {
      setBusy(false)
    }
  }

  const addComment = async () => {
    if (!open || !comment.trim()) return
    setBusy(true)
    setDetailError(null)
    try {
      await addActionComment(tokenRef.current, open.id, { tenantId, comment: comment.trim() })
      setComment("")
      getActionUpdates(tokenRef.current, tenantId, open.id)
        .then((list) => setHistory(Array.isArray(list) ? list : []))
        .catch(() => setHistory([]))
    } catch (e) {
      setDetailError(friendlyErrorLang(lang, e))
    } finally {
      setBusy(false)
    }
  }

  if (rows === null && !error) return <PortalLoading label={t("nav.actions")} />
  if (error) return <PortalError message={error} onRetry={load} />

  const mayStart = isOwner && mayWork
  const mayRequest = isOwner && mayWork

  return (
    <div className="platform-stack">
      {note ? <div className="inspection-alert">{note}</div> : null}
      <div className="panel platform-panel">
        <div className="panel-header">
          <h2>{t("actions.title")}</h2>
          <div className="platform-actions">
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label={t("actions.col.status")}>
              <option value="">{t("actions.filter.all")}</option>
              <option value="open">{t("astatus.open")}</option>
              <option value="in_progress">{t("astatus.in_progress")}</option>
              <option value="closure_requested">{t("astatus.closure_requested")}</option>
              <option value="closed">{t("astatus.closed")}</option>
            </select>
            {membershipId ? (
              <label className="platform-inline-check">
                <input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} />
                {t("actions.mine")}
              </label>
            ) : null}
            <button type="button" className="button-outline" onClick={load}>
              {t("actions.refresh")}
            </button>
          </div>
        </div>
        {(rows ?? []).length === 0 ? (
          <PortalEmpty title={t("actions.empty.title")} hint={t("actions.empty.hint")} />
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">{t("actions.col.title")}</th>
                <th scope="col">{t("actions.col.site")}</th>
                <th scope="col">{t("actions.col.owner")}</th>
                <th scope="col">{t("actions.col.priority")}</th>
                <th scope="col">{t("actions.col.status")}</th>
                <th scope="col">{t("actions.col.due")}</th>
                <th scope="col">
                  <span className="sr-only">{t("actions.col.open")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {(rows ?? []).map((r) => (
                <tr key={r.id}>
                  <td>{r.title}</td>
                  <td>{siteLabel(siteNames, r.siteId)}</td>
                  <td>{memberNames.get(r.ownerMembershipId ?? "") ?? "—"}</td>
                  <td>
                    <span className={`priority-chip priority-${r.priority}`}>{t(`priority.${r.priority}` as never)}</span>
                  </td>
                  <td>
                    <span className={`status-chip status-${r.status}`}>{t(`astatus.${r.status}` as never)}</span>
                  </td>
                  <td className="platform-muted">
                    {r.planDueAt ? new Date(r.planDueAt).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB") : "—"}
                  </td>
                  <td>
                    <button type="button" className="button-outline" onClick={() => openDetail(r)}>
                      {t("actions.col.open")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {open ? (
        <div className="panel platform-panel">
          <div className="panel-header">
            <h2>{open.title}</h2>
            <div className="platform-actions">
              <button type="button" className="button-outline" onClick={() => setOpenId(null)}>
                {t("actions.detail.close")}
              </button>
            </div>
          </div>
          <div className="platform-stack">
            {detailError ? <div className="inspection-alert">{detailError}</div> : null}
            <p className="platform-muted">{open.description || "—"}</p>
            <div className="inspection-meta">
              <span>{t("actions.col.owner")}: {memberNames.get(open.ownerMembershipId ?? "") ?? "—"}</span>
              <span>{t("actions.col.status")}: {t(`astatus.${open.status}` as never)}</span>
              <span>{t("actions.col.due")}: {open.planDueAt ? new Date(open.planDueAt).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB") : "—"}</span>
            </div>
            <div className="platform-actions">
              {open.status === "open" && mayStart ? (
                <button type="button" className="button-primary" onClick={() => move("in_progress")} disabled={busy}>
                  {t("actions.start")}
                </button>
              ) : null}
              {open.status === "in_progress" && mayRequest ? (
                <button type="button" className="button-primary" onClick={() => move("closure_requested")} disabled={busy}>
                  {t("actions.request")}
                </button>
              ) : null}
              {open.status === "closure_requested" && mayClose ? (
                <button type="button" className="button-primary" onClick={() => move("closed")} disabled={busy}>
                  {t("actions.close")}
                </button>
              ) : null}
              {open.status === "closure_requested" && mayClose ? (
                <button type="button" className="button-outline" onClick={() => move("in_progress")} disabled={busy}>
                  {t("actions.return")}
                </button>
              ) : null}
            </div>
            <h3>{t("actions.detail.history")}</h3>
            {history === null ? (
              <PortalLoading label={t("actions.detail.history")} />
            ) : history.length === 0 ? (
              <p className="platform-muted">{t("actions.detail.noHistory")}</p>
            ) : (
              <ul className="inspection-history">
                {history.map((h) => (
                  <li key={h.id}>
                    <strong>{t(`astatus.${h.status}` as never)}</strong>
                    <span className="platform-muted">
                      {" · "}
                      {h.actorName || memberNames.get(h.actorMembershipId ?? "") || memberNames.get(h.actorId ?? "") || "—"}
                      {" · "}
                      {new Date(h.at).toLocaleString(lang === "ar" ? "ar-EG" : "en-GB")}
                    </span>
                    {h.comment ? <div>{h.comment}</div> : null}
                  </li>
                ))}
              </ul>
            )}
            <div className="platform-actions">
              <input
                type="text"
                value={comment}
                placeholder={t("actions.comment.placeholder")}
                onChange={(e) => setComment(e.target.value)}
              />
              <button type="button" className="button-outline" onClick={addComment} disabled={busy || !comment.trim()}>
                {t("actions.comment.add")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
