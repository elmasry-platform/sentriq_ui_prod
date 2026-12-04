"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { CheckCircle2, XCircle } from "lucide-react"
import { ApiError, rpc } from "@/lib/portal/api"
import { useFriendlyError, useT } from "@/lib/portal/i18n"
import { PortalEmpty, PortalError, PortalLoading } from "./states"

interface EntitlementRow { entitlement_kind: string; entitlement_key: string; entitled: boolean }

export function EntitlementsPanel({ accessToken, tenantId }: { accessToken: string; tenantId: string }) {
  const t = useT()
  const fe = useFriendlyError()
  const tokenRef = useRef(accessToken)
  tokenRef.current = accessToken
  const [rows, setRows] = useState<EntitlementRow[] | null>(null)
  const [denied, setDenied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  const load = useCallback(() => {
    setError(null)
    setDenied(false)
    setRows(null)
    setTick((v) => v + 1)
  }, [])

  useEffect(() => {
    let active = true
    setError(null)
    setDenied(false)
    rpc<EntitlementRow[]>("list_my_entitlements", { p_tenant_id: tenantId }, tokenRef.current)
      .then((r) => { if (active) setRows(r) })
      .catch((e) => {
        if (!active) return
        if (e instanceof ApiError && e.status === 403) setDenied(true)
        else setError(fe(e))
      })
    return () => { active = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId, tick])

  if (denied) return <PortalEmpty titleKey="ent.denied.title" hintKey="ent.denied.hint" />
  if (error) return <PortalError message={error} onRetry={load} />
  if (!rows) return <PortalLoading label={t("ent.loading")} />
  if (rows.length === 0) return <PortalEmpty titleKey="ent.empty.title" hintKey="ent.empty.hint" />

  return (
    <div className="panel platform-panel">
      <div className="panel-header">
        <div>
          <h2>{t("ent.panel.title")}</h2>
        </div>
      </div>
      <table className="data-table">
        <thead>
          <tr><th>{t("ent.kind")}</th><th>{t("ent.entitlement")}</th><th>{t("ent.state")}</th></tr>
        </thead>
        <tbody>
          {rows.map((e) => (
            <tr key={`${e.entitlement_kind}:${e.entitlement_key}`}>
              <td data-label={t("ent.kind")}><span className="ux-badge platform-capitalize">{e.entitlement_kind}</span></td>
              <td data-label={t("ent.entitlement")}><bdi dir="ltr">{e.entitlement_key}</bdi></td>
              <td data-label={t("ent.state")}>
                {e.entitled
                  ? <span className="ux-badge ux-badge-approved"><CheckCircle2 size={13} /> {t("ent.entitled")}</span>
                  : <span className="ux-badge ux-badge-returned"><XCircle size={13} /> {t("ent.notEntitled")}</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
