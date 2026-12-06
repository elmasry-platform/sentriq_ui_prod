"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { PortalEmpty, PortalError, PortalLoading } from "@/components/portal/states"
import { friendlyErrorLang, usePortalLang, useT } from "@/lib/portal/i18n"
import { authorize, createAction, getFindings, select, type FindingRow } from "@/lib/portal/api"
import { siteLabel, siteNameMap, type DirectoryMember, type DirectorySite } from "@/lib/portal/directory"

const PRIORITIES = ["low", "medium", "high", "critical"] as const

/**
 * The company findings register: every finding an inspection produced, newest first, with the
 * action that closes it. The backend decides what the caller may see and do; this screen only
 * reflects that, so a person without the manage permission never sees a create form that would fail.
 */
export function FindingsReal({ accessToken, tenantId }: { accessToken: string; tenantId: string }) {
  const t = useT()
  const lang = usePortalLang()
  const tokenRef = useRef(accessToken)
  tokenRef.current = accessToken

  const [rows, setRows] = useState<FindingRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState("")
  const [sites, setSites] = useState<DirectorySite[]>([])
  const [members, setMembers] = useState<DirectoryMember[]>([])
  // Manage is a site-scoped decision, so it is asked per site the findings belong to, not once for the company.
  const [manageSites, setManageSites] = useState<Set<string>>(new Set())
  const [note, setNote] = useState<string | null>(null)

  const [openId, setOpenId] = useState<string | null>(null)
  const [owner, setOwner] = useState("")
  const [priority, setPriority] = useState<string>("")
  const [planDue, setPlanDue] = useState("")
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const load = useCallback(() => {
    setError(null)
    getFindings(tokenRef.current, tenantId, { status: statusFilter || undefined, limit: 100 })
      .then((list) => setRows(Array.isArray(list) ? list : []))
      .catch((e: unknown) => {
        setRows([])
        setError(friendlyErrorLang(lang, e))
      })
  }, [tenantId, statusFilter, lang])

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

  useEffect(() => {
    if (!rows || rows.length === 0) return
    const siteIds = Array.from(new Set(rows.map((r) => r.siteId)))
    let live = true
    Promise.all(
      siteIds.map((siteId) => authorize(tokenRef.current, tenantId, "hse.actions.manage", "create", siteId).catch(() => false)),
    ).then((allowed) => {
      if (live) setManageSites(new Set(siteIds.filter((_, i) => allowed[i])))
    })
    return () => {
      live = false
    }
  }, [rows, tenantId])

  const siteNames = useMemo(() => siteNameMap(sites), [sites])
  const owners = useMemo(
    () => members.filter((m) => typeof m.membershipId === "string" && m.membershipId.length > 0),
    [members],
  )

  const startAction = (id: string) => {
    setOpenId(id)
    setOwner("")
    setPriority("")
    setPlanDue("")
    setFormError(null)
  }

  const submit = async () => {
    if (!openId) return
    if (!owner) {
      setFormError(t("findings.needsOwner"))
      return
    }
    setBusy(true)
    setFormError(null)
    try {
      await createAction(tokenRef.current, {
        tenantId,
        findingId: openId,
        ownerMembershipId: owner,
        ...(priority ? { priority } : {}),
        ...(planDue ? { planDueAt: new Date(`${planDue}T12:00:00`).toISOString() } : {}),
      })
      setOpenId(null)
      setNote(t("findings.created"))
      load()
    } catch (e) {
      setFormError(friendlyErrorLang(lang, e))
    } finally {
      setBusy(false)
    }
  }

  if (rows === null && !error) return <PortalLoading label={t("nav.findings")} />
  if (error) return <PortalError message={error} onRetry={load} />

  return (
    <div className="platform-stack">
      {note ? <div className="inspection-alert">{note}</div> : null}
      <div className="panel platform-panel">
        <div className="panel-header">
          <h2>{t("findings.title")}</h2>
          <div className="platform-actions">
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label={t("findings.col.status")}>
              <option value="">{t("findings.filter.all")}</option>
              <option value="open">{t("fstatus.open")}</option>
              <option value="action_created">{t("fstatus.action_created")}</option>
              <option value="resolved">{t("fstatus.resolved")}</option>
            </select>
            <button type="button" className="button-outline" onClick={load}>
              {t("actions.refresh")}
            </button>
          </div>
        </div>
        {(rows ?? []).length === 0 ? (
          <PortalEmpty title={t("findings.empty.title")} hint={t("findings.empty.hint")} />
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">{t("findings.col.title")}</th>
                <th scope="col">{t("findings.col.answer")}</th>
                <th scope="col">{t("findings.col.site")}</th>
                <th scope="col">{t("findings.col.priority")}</th>
                <th scope="col">{t("findings.col.status")}</th>
                <th scope="col">{t("findings.col.created")}</th>
                <th scope="col">
                  <span className="sr-only">{t("findings.col.action")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {(rows ?? []).map((r) => (
                <tr key={r.id}>
                  <td>{r.title}</td>
                  <td className="platform-muted">{r.description || "—"}</td>
                  <td>{siteLabel(siteNames, r.siteId)}</td>
                  <td>
                    <span className={`priority-chip priority-${r.priority}`}>{t(`priority.${r.priority}` as never)}</span>
                  </td>
                  <td>{t(`fstatus.${r.status}` as never)}</td>
                  <td className="platform-muted">{new Date(r.createdAt).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB")}</td>
                  <td>
                    {manageSites.has(r.siteId) && r.status === "open" ? (
                      <button type="button" className="button-primary" onClick={() => startAction(r.id)}>
                        {t("findings.create")}
                      </button>
                    ) : (
                      <span className="platform-muted">{r.status === "open" ? "" : t("findings.hasAction")}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {openId ? (
        <div className="panel platform-panel">
          <div className="panel-header">
            <h2>{t("findings.create.title")}</h2>
          </div>
          <div className="platform-stack">
            {formError ? <div className="inspection-alert">{formError}</div> : null}
            <label>
              {t("findings.owner")}
              <select value={owner} onChange={(e) => setOwner(e.target.value)}>
                <option value="">{t("findings.pickOwner")}</option>
                {owners.map((m) => (
                  <option key={m.membershipId} value={m.membershipId ?? ""}>
                    {m.displayName || m.membershipId}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("findings.col.priority")}
              <select value={priority} onChange={(e) => setPriority(e.target.value)}>
                <option value="">{t("findings.fromFinding")}</option>
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {t(`priority.${p}` as never)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("findings.due")}
              <input type="date" value={planDue} onChange={(e) => setPlanDue(e.target.value)} />
            </label>
            <div className="platform-actions">
              <button type="button" className="button-primary" onClick={submit} disabled={busy}>
                {t("findings.submit")}
              </button>
              <button type="button" className="button-outline" onClick={() => setOpenId(null)} disabled={busy}>
                {t("findings.cancel")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
