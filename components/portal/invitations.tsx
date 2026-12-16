"use client"

import { companyInviteErrorKey } from "@/lib/portal/invite-error"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Copy, LoaderCircle, Plus } from "lucide-react"
import { rpc } from "@/lib/portal/api"
import { dateLocale, tryCopy, useFriendlyError, usePortalLang, useT, type CopyKey } from "@/lib/portal/i18n"
import { permissionLabel } from "@/lib/portal/perm-label"
import { capabilityName } from "@/lib/portal/capability-name"
import { ROLE_PRESETS, isOperational, presetKeys, type CatalogKey, type PresetId } from "@/lib/portal/presets"
import { Dialog } from "@/components/sentriq/dialog"
import type { CompanyRow } from "./companies"
import { PortalEmpty, PortalError, PortalLoading } from "./states"

interface InvitationRow {
  id: string; tenant_id: string; company_name: string; email: string; invitee_name: string | null; intended_level: string
  origin: string; created_at: string; expires_at: string; status: "pending" | "accepted" | "expired" | "revoked"
  revoke_reason: string | null; decision_count: number
}
type Choice = "default" | "allow" | "deny"
const LEVEL_KEY: Record<string, CopyKey> = {
  company_superadmin: "level.company_superadmin", company_admin: "level.company_admin", employee: "level.employee",
}
const STATUS_TONE: Record<string, string> = { pending: "b-blue", accepted: "ux-badge-approved", expired: "b-grey", revoked: "ux-badge-returned" }

/** Operator mode (Owner, Sub-owner): any company, any level. Company mode (Superadmin): own company, Admins and Employees (never Superadmin).
 *  The server enforces both; the form only offers what the caller may do. The one-time link is shown once. */
export function InvitationsPage({ accessToken, ownTenantId, canCreate = true, canRevoke = true }: {
  accessToken: string; ownTenantId?: string; canCreate?: boolean; canRevoke?: boolean
}) {
  const t = useT()
  const fe = useFriendlyError()
  const lang = usePortalLang()
  const tokenRef = useRef(accessToken)
  tokenRef.current = accessToken
  const [rows, setRows] = useState<InvitationRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [companies, setCompanies] = useState<CompanyRow[] | null>(ownTenantId ? [] : null)
  const [companiesError, setCompaniesError] = useState<string | null>(null)
  const [companiesTick, setCompaniesTick] = useState(0)
  const [tick, setTick] = useState(0)
  const reload = useCallback(() => setTick((n) => n + 1), [])
  const reloadCompanies = useCallback(() => {
    setCompanies(null)
    setCompaniesError(null)
    setCompaniesTick((n) => n + 1)
  }, [])
  const [creating, setCreating] = useState(() => {
    if (typeof window === "undefined") return false
    const params = new URLSearchParams(window.location.search)
    return params.has("level") || params.has("invite")
  })
  const [revoking, setRevoking] = useState<InvitationRow | null>(null)
  const [created, setCreated] = useState<{ email: string; link: string } | null>(null)

  useEffect(() => {
    let active = true
    setError(null)
    rpc<{ rows: InvitationRow[] }>("list_invitations", { p_tenant_id: ownTenantId ?? null, p_status: null, p_limit: 100 }, tokenRef.current)
      .then((r) => { if (active) setRows(r.rows ?? []) })
      .catch((e) => { if (active) { setRows([]); setError(fe(e)) } })
    return () => { active = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownTenantId, tick])

  useEffect(() => {
    if (ownTenantId) { setCompanies([]); setCompaniesError(null); return }
    let active = true
    setCompaniesError(null)
    rpc<{ rows: CompanyRow[] }>("platform_list_companies", { p_limit: 100 }, tokenRef.current)
      .then((r) => {
        if (active) setCompanies((r.rows ?? []).filter((c) => c.status === "active"))
      })
      .catch((e) => {
        if (active) { setCompanies([]); setCompaniesError(fe(e)) }
      })
    return () => { active = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownTenantId, companiesTick])

  const fmt = (iso: string) => new Date(iso).toLocaleDateString(dateLocale(lang))

  return (
    <div className="panel platform-panel" data-testid="invitations">
      <div className="panel-header">
        <div><h2>{t("invites.title")}</h2></div>
        {canCreate ? <button type="button" className="button-primary" onClick={() => setCreating(true)}><Plus size={14} /> {t("invites.new")}</button> : null}
      </div>
      {error ? <PortalError message={error} onRetry={reload} /> : !rows ? <PortalLoading label={t("companies.loading")} />
        : rows.length === 0 ? <PortalEmpty title={t("invites.empty")} hint={t("invites.subtitle")} />
        : (
          <table className="data-table">
            <thead><tr>
              <th>{t("invites.col.person")}</th>{ownTenantId ? null : <th>{t("invites.col.company")}</th>}<th>{t("invites.col.status")}</th><th>{t("invites.col.expires")}</th><th>{t("invites.col.actions")}</th>
            </tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="cell-wrap" data-label={t("invites.col.person")}><div className="cell-stack"><strong className="platform-cell-strong">{r.invitee_name ? <bdi>{r.invitee_name}</bdi> : <bdi dir="ltr">{r.email}</bdi>}</strong>{r.invitee_name ? <div className="platform-muted"><bdi dir="ltr">{r.email}</bdi></div> : null}
                    <div className="platform-muted">{LEVEL_KEY[r.intended_level] ? t(LEVEL_KEY[r.intended_level]) : r.intended_level} · {r.decision_count > 0 ? t("invites.access.count", { count: r.decision_count }) : t("invites.access.none")}</div></div></td>
                  {ownTenantId ? null : <td className="cell-wrap" data-label={t("invites.col.company")}><bdi>{r.company_name}</bdi></td>}
                  <td data-label={t("invites.col.status")}><div className="cell-stack"><span className={`ux-badge ${STATUS_TONE[r.status]}`}>{t(`invites.status.${r.status}` as CopyKey)}</span>{r.revoke_reason && r.status === "revoked" ? <div className="platform-muted"><bdi>{r.revoke_reason}</bdi></div> : null}</div></td>
                  <td data-label={t("invites.col.expires")}>{fmt(r.expires_at)}</td>
                  <td data-label={t("invites.col.actions")}>{canRevoke && r.status === "pending" ? <button type="button" className="button-outline platform-warn" onClick={() => setRevoking(r)}>{t("invites.revoke")}</button> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      {canCreate && creating ? (
        <CreateInvitation
          accessToken={accessToken}
          ownTenantId={ownTenantId}
          companies={companies}
          companiesError={companiesError}
          onRetryCompanies={reloadCompanies}
          onClose={() => setCreating(false)}
          onCreated={(email, link) => { setCreating(false); setCreated({ email, link }); reload() }}
        />
      ) : null}
      {revoking ? <RevokeDialog accessToken={accessToken} row={revoking} onClose={() => setRevoking(null)} onDone={() => { setRevoking(null); reload() }} /> : null}
      {created ? <LinkDialog email={created.email} link={created.link} onClose={() => setCreated(null)} /> : null}
    </div>
  )
}

function CreateInvitation({ accessToken, ownTenantId, companies, companiesError, onRetryCompanies, onClose, onCreated }: {
  accessToken: string; ownTenantId?: string; companies: CompanyRow[] | null; companiesError: string | null; onRetryCompanies: () => void; onClose: () => void; onCreated: (email: string, link: string) => void
}) {
  const t = useT()
  const fe = useFriendlyError()
  const lang = usePortalLang()
  const tokenRef = useRef(accessToken)
  tokenRef.current = accessToken
  const qs = typeof window === "undefined" ? new URLSearchParams() : new URLSearchParams(window.location.search)
  const requestedCompany = qs.get("company") ?? ""
  const [tenantId, setTenantId] = useState(ownTenantId ?? "")
  useEffect(() => {
    if (ownTenantId || !companies || !requestedCompany) return
    setTenantId((cur) => cur || (companies.some((c) => c.id === requestedCompany) ? requestedCompany : ""))
  }, [ownTenantId, companies, requestedCompany])
  const [email, setEmail] = useState("")
  const [name, setName] = useState("")
  const [level, setLevel] = useState(ownTenantId ? "employee" : qs.get("level") === "company_superadmin" ? "company_superadmin" : "employee")
  const [days, setDays] = useState(7)
  const [catalog, setCatalog] = useState<CatalogKey[]>([])
  const [catalogError, setCatalogError] = useState<string | null>(null)
  const [catalogTick, setCatalogTick] = useState(0)
  useEffect(() => {
    let active = true
    setCatalogError(null)
    rpc<CatalogKey[]>("list_permission_catalog", {}, tokenRef.current)
      .then((r) => { if (active) setCatalog(Array.isArray(r) ? r : []) })
      .catch((e) => { if (active) { setCatalog([]); setCatalogError(fe(e)) } })
    return () => { active = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalogTick])
  const allKeys = useMemo(() => catalog.filter(isOperational).map((k) => k.permission_key), [catalog])
  // The catalogue row carries the names; the key is the fallback, never a composed phrase.
  const byKey = useMemo(() => {
    const map = new Map<string, { permissionKey: string; moduleKey: string | null; featureKey: string | null; labelEn: string | null; labelAr: string | null }>()
    for (const row of catalog) {
      map.set(row.permission_key, {
        permissionKey: row.permission_key,
        moduleKey: row.module_key ?? null,
        featureKey: (row as { feature_key?: string | null }).feature_key ?? null,
        labelEn: (row as { label_en?: string | null }).label_en ?? null,
        labelAr: (row as { label_ar?: string | null }).label_ar ?? null,
      })
    }
    return map
  }, [catalog])
  const [choices, setChoices] = useState<Record<string, Choice>>({})
  const [reason, setReason] = useState("")
  const [moreOpen, setMoreOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const levels = ownTenantId ? ["company_admin", "employee"] : ["company_superadmin", "company_admin", "employee"]
  const decisions = useMemo(() => Object.entries(choices).filter(([, c]) => c !== "default").map(([permission_key, decision]) => ({ permission_key, decision })), [choices])
  const withAccess = level !== "company_superadmin"
  const valid = !!tenantId && /.+@.+\..+/.test(email.trim()) && name.trim().length > 0 && (!withAccess || decisions.length === 0 || reason.trim().length >= 3)

  const preset = (id: PresetId) => setChoices(Object.fromEntries(presetKeys(id, catalog).map((k) => [k, "allow" as Choice])))

  async function submit() {
    setBusy(true); setErr(null)
    const token = tokenRef.current
    try {
      const ttl = `${Math.min(30, Math.max(1, days))} days`
      const dec = withAccess ? decisions : []
      const res = ownTenantId
        ? await rpc<{ invitation_id: string; token: string }[]>("create_company_invitation", {
            p_tenant_id: tenantId, p_email: email.trim(), p_level: level, p_ttl: ttl, p_name: name.trim(), p_decisions: dec, p_reason: dec.length ? reason.trim() : null,
          }, token)
        : await rpc<{ invitation_id: string; token: string }[]>("platform_create_invitation", {
            p_tenant_id: tenantId, p_email: email.trim(), p_name: name.trim(), p_level: level, p_ttl: ttl, p_decisions: dec, p_reason: dec.length ? reason.trim() : "Invitation created",
          }, token)
      const inviteToken = Array.isArray(res) ? res[0]?.token : (res as unknown as { token: string }).token
      if (!inviteToken) throw new Error("request_failed_500")
      onCreated(email.trim(), `${window.location.origin}/portal/accept/#token=${inviteToken}`)
    } catch (e) { const k = ownTenantId ? companyInviteErrorKey(e) : null; setErr(k ? t(k) : fe(e)); setBusy(false) }
  }

  return (
    <Dialog title={t("invites.new")} closeLabel={t("companies.cancel")} onClose={onClose}>
      <div className="invite-form">
        {ownTenantId ? null : (
          <div>
            <label>{t("invites.form.company")}
              <select
                value={tenantId}
                disabled={!companies || !!companiesError || companies.length === 0}
                onChange={(e) => setTenantId(e.target.value)}
                aria-label={t("invites.form.company")}
              >
                {!companies ? <option value="">{t("companies.loading")}</option>
                  : companies.length === 0 ? <option value="">{t("access.noCompanies")}</option>
                  : (
                    <>
                      <option value="">—</option>
                      {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </>
                  )}
              </select>
            </label>
            {companiesError ? (
              <div className="access-save-row">
                <p className="inspection-alert" role="alert">{companiesError}</p>
                <button type="button" className="button-outline" onClick={onRetryCompanies}>{t("generic.retry")}</button>
              </div>
            ) : null}
          </div>)}
        <label>{t("invites.form.name")}<input value={name} onChange={(e) => setName(e.target.value)} maxLength={200} data-autofocus /></label>
        <label>{t("invites.form.email")}<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} dir="ltr" /></label>
        <label>{t("invites.form.level")}
          <select value={level} onChange={(e) => setLevel(e.target.value)} aria-label={t("invites.form.level")}>
            {levels.map((l) => <option key={l} value={l}>{t(LEVEL_KEY[l])}</option>)}
          </select>
        </label>
        <details className="more-options" open={moreOpen || decisions.length > 0} onToggle={(e) => setMoreOpen(e.currentTarget.open)}>
        <summary>{t("more.options")}</summary>
        <label>{t("invites.form.days")}<input type="number" min={1} max={30} value={days} onChange={(e) => setDays(Number(e.target.value) || 7)} /></label>
        <fieldset className="invite-access">
          <legend>{t("invites.form.access")}</legend>
          {!withAccess ? <p className="platform-muted">{t("invites.form.noAccess")}</p>
            : catalogError ? (
              <div className="access-save-row">
                <p className="inspection-alert" role="alert">{catalogError}</p>
                <button type="button" className="button-outline" onClick={() => setCatalogTick((n) => n + 1)}>{t("generic.retry")}</button>
              </div>
            ) : (
            <>
              <p className="access-audit-note">{t("invites.form.access.hint")}</p>
              <div className="access-presets">
                {ROLE_PRESETS.map((p) => <button key={p.id} type="button" className="button-outline" title={t(p.hintKey)} onClick={() => preset(p.id)}>{t(p.labelKey)}</button>)}
                <button type="button" className="button-outline" onClick={() => setChoices({})}>{t("ea.perms.choice.default")}</button>
              </div>
              <div className="invite-keys">
                {allKeys.map((k) => {
                  const c = choices[k] ?? "default"
                  const label = capabilityName(byKey.get(k), k, lang).text
                  return (
                    <div key={k} className="invite-key-row">
                      <span>{label}</span>
                      <div className="seg" role="radiogroup" aria-label={label}>
                        {(["default", "allow", "deny"] as Choice[]).map((o) => (
                          <button key={o} type="button" role="radio" aria-checked={c === o} className={`seg-option${c === o ? ` seg-on-${o}` : ""}`} onClick={() => setChoices((prev) => ({ ...prev, [k]: o }))}>{t(`ea.perms.choice.${o}` as CopyKey)}</button>
                        ))}
                      </div>
                    </div>
                  )
                })}
              </div>
              {decisions.length > 0 ? <label>{t("invites.form.reason")}<input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} /></label> : null}
            </>
          )}
        </fieldset>
        </details>
        <div className="invite-sticky">
          {err ? <p className="inspection-alert" role="alert">{err}</p> : null}
          <div className="inspection-modal-actions">
            <button type="button" className="button-outline" onClick={onClose}>{t("companies.cancel")}</button>
            <button type="button" className="button-primary" disabled={!valid || busy} onClick={submit}>{busy ? <LoaderCircle size={14} className="spin" /> : null} {t("invites.form.submit")}</button>
          </div>
        </div>
      </div>
    </Dialog>
  )
}

function RevokeDialog({ accessToken, row, onClose, onDone }: { accessToken: string; row: InvitationRow; onClose: () => void; onDone: () => void }) {
  const t = useT()
  const fe = useFriendlyError()
  const tokenRef = useRef(accessToken)
  tokenRef.current = accessToken
  const [reason, setReason] = useState("")
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  async function go() {
    setBusy(true); setErr(null)
    try { await rpc("revoke_invitation", { p_invitation_id: row.id, p_reason: reason.trim() }, tokenRef.current); onDone() } catch (e) { setErr(fe(e)); setBusy(false) }
  }
  return (
    <Dialog title={t("invites.revoke.title")} closeLabel={t("companies.cancel")} onClose={onClose}>
      <p className="ux-dialog-hint">{t("invites.revoke.hint")}</p>
      <label>{t("companies.reason")}<textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} data-autofocus /></label>
      {err ? <p className="inspection-alert" role="alert">{err}</p> : null}
      <div className="inspection-modal-actions">
        <button type="button" className="button-outline" onClick={onClose}>{t("companies.cancel")}</button>
        <button type="button" className="button-primary" disabled={reason.trim().length < 3 || busy} onClick={go}>{t("invites.revoke.confirm")}</button>
      </div>
    </Dialog>
  )
}

function LinkDialog({ email, link, onClose }: { email: string; link: string; onClose: () => void }) {
  const t = useT()
  const [copied, setCopied] = useState(false)
  return (
    <Dialog title={t("invites.created.title")} closeLabel={t("invites.created.close")} onClose={onClose}>
      <p className="ux-dialog-hint">{t("invites.created.hint", { email })}</p>
      <input readOnly value={link} aria-label={t("invites.created.copy")} onFocus={(e) => e.currentTarget.select()} className="invite-link" dir="ltr" />
      <div className="inspection-modal-actions">
        <button type="button" className="button-outline" onClick={async () => { await navigator.clipboard.writeText(link).catch(() => {}); setCopied(true) }}><Copy size={14} /> {copied ? t("invites.created.copied") : t("invites.created.copy")}</button>
        <button type="button" className="button-primary" onClick={onClose}>{t("invites.created.close")}</button>
      </div>
    </Dialog>
  )
}
