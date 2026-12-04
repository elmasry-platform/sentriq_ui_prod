"use client"

// Real Backend Forms screen (portal). Talks to the staging Backend through lib/server/client.
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ArchiveX, CheckCircle2, Clock, FileEdit } from "lucide-react"
import { createBackendClient, type ApiResult } from "@/lib/server/client"
import { BACKEND_URL } from "@/lib/portal/supabase"
import { failMessage } from "@/lib/forms/fail-text"
import { MIN_RETIRE_REASON, reasonTooShort, readCompare, versionNumbers, readCompareDetail, questionTitleMap, isOwnWork, allowedActions, appliedAfter, cleanText, textRequired, buildFormBody, checkNewForm, toBuilderForm, fromBuilderForm, definitionSummary, isOutcomeUnknown, pickTitle, statusKnown, verifyAfterUnknown, type BuilderSaveResult, type FormRow } from "@/lib/forms/backend-forms"
import { InspectionBuilder } from "@/components/sentriq/inspection-builder"
import type { FormDefinition } from "@/lib/forms/domain"
import { readCheck, problemLine } from "@/lib/forms/check-result"
import { dateLocale, usePortalLang, useT } from "@/lib/portal/i18n"
import { PortalEmpty, PortalError, PortalLoading } from "./states"

/** Backend page size (default 50). */
export const LIST_LIMIT = 50
/** `make` rebuilds the text in the current language, so a message already on screen follows an EN/AR switch. dir="auto" puts the full stop on the correct side of mixed text. */
type Msg = { tone: "ok" | "warn" | "error"; text: string; make?: (lang: "en" | "ar", t: (k: never) => string) => string } | null
const failLater = (r: Extract<ApiResult<unknown>, { ok: false }>) => (lang: "en" | "ar") => failMessage(r, lang)
function Note({ msg }: { msg: Msg }) {
  const t = useT(); const lang = usePortalLang()
  if (!msg) return null
  const text = msg.make ? msg.make(lang, t as never) : msg.text
  return msg.tone === "error"
    ? <p className="inspection-alert" role="alert" dir="auto">{text}</p>
    : <p className="platform-muted" role="status" dir="auto"><strong>{text}</strong></p>
}

export function FormsReal({ accessToken, tenantId, userId }: { accessToken: string; tenantId: string; userId?: string }) {
  const t = useT()
  const lang = usePortalLang()
  const tokenRef = useRef(accessToken)
  tokenRef.current = accessToken
  const client = useMemo(() => createBackendClient({ baseUrl: BACKEND_URL, getToken: () => tokenRef.current }), [])
  // Language is read from a ref: switching EN/AR must not change this function, or the open form would re-read and lose unsaved input.
  const langRef = useRef(lang)
  langRef.current = lang
  const failText = useCallback((r: Extract<ApiResult<unknown>, { ok: false }>) => failMessage(r, langRef.current), [])

  const [rows, setRows] = useState<FormRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [offset, setOffset] = useState(0)
  const [listBusy, setListBusy] = useState(false)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<"all" | "draft" | "in_approval" | "published" | "retired">("all")
  const [openId, setOpenId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [autoEdit, setAutoEdit] = useState(false)
  const [msg, setMsg] = useState<Msg>(null)
  const [openMsg, setOpenMsg] = useState<Msg>(null)
  const selfUserId = userId ?? null

  const formUrl = (id: string | null) => {
    const params = new URLSearchParams(window.location.search)
    if (id) params.set("id", id)
    else params.delete("id")
    const qs = params.toString()
    return `${window.location.pathname}${qs ? `?${qs}` : ""}`
  }

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("id")
    if (id) setOpenId(id)
    const onPop = () => {
      const nextId = new URLSearchParams(window.location.search).get("id")
      setOpenId(nextId)
      setMsg(null)
      setOpenMsg(null)
      if (!nextId) {
        setError(null)
        setTick((v) => v + 1)
      }
    }
    window.addEventListener("popstate", onPop)
    return () => window.removeEventListener("popstate", onPop)
  }, [])

  const open = (id: string | null, first: Msg = null, edit = false) => {
    setOpenId(id); setMsg(null); setOpenMsg(first); setAutoEdit(edit)
    if (!id) setError(null)
    const nextUrl = formUrl(id)
    if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
      window.history.pushState(null, "", nextUrl)
    }
  }

  useEffect(() => {
    let active = true
    setError(null)
    setListBusy(true)
    client.listForms({ tenantId, limit: String(LIST_LIMIT), offset: String(offset) }).then((r) => {
      if (!active) return
      setListBusy(false)
      if (r.ok) {
        const raw = Array.isArray(r.data) ? r.data : ((r.data as { items?: unknown; forms?: unknown } | undefined)?.items ?? (r.data as { forms?: unknown } | undefined)?.forms ?? [])
        setRows((Array.isArray(raw) ? raw : []) as FormRow[])
      } else {
        setError(failText(r))
      }
    })
    return () => { active = false }
  }, [client, tenantId, tick, offset, failText])

  const reload = () => { setRows(null); setTick((v) => v + 1) }
  // Refresh in the background: keeps the list (and an open form with its message) on screen.
  const refresh = () => setTick((v) => v + 1)

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (rows ?? []).filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false
      if (!q) return true
      return `${r.title?.en ?? ""} ${r.title?.ar ?? ""} ${r.category ?? ""}`.toLowerCase().includes(q)
    })
  }, [rows, search, statusFilter])

  if (error && !openId) return <PortalError message={error} onRetry={reload} />
  if (!rows && !openId) return <PortalLoading label={t("forms.loading")} />
  const current = openId ? rows?.find((r) => r.id === openId) : undefined

  if (openId) {
    return (
      <FormDetail key={openId} userId={selfUserId} openId={openId} row={current} client={client} tenantId={tenantId} lang={lang} failText={failText}
        autoEdit={autoEdit}
        onBack={() => { open(null); refresh() }} onChanged={refresh} initialMsg={openMsg} onOpen={(nid, first) => open(nid, first)} />
    )
  }

  const hasListContent = (rows?.length ?? 0) > 0 || offset > 0

  return (
    <div className="platform-stack">
      <div className="panel platform-panel">
        <div className="panel-header">
          <h2>{t("forms.title")}</h2>
          <button type="button" className="button-primary" onClick={() => { setAdding((v) => !v); setMsg(null) }}>{t("forms.new")}</button>
        </div>
        <Note msg={msg} />
        {adding ? <NewForm client={client} tenantId={tenantId} failText={failText} onCreated={(id) => { setAdding(false); refresh(); open(id, null, true) }} onCancel={() => setAdding(false)} /> : null}
        {hasListContent ? (
          <div className="platform-filter-bar">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("forms.search")}
              aria-label={t("forms.search")}
            />
            <div className="forms-filters" role="group" aria-label={t("forms.col.status")}>
              {(["all", "draft", "in_approval", "published", "retired"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  className={statusFilter === st ? "active" : undefined}
                  aria-pressed={statusFilter === st}
                  onClick={() => setStatusFilter(st)}
                >
                  {t(`forms.filter.${st}` as never)}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        {!rows || rows.length === 0 || filteredRows.length === 0 ? <PortalEmpty titleKey="forms.empty.title" hintKey="forms.empty.hint" /> : (
          <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t("forms.col.title")}</th>
                <th>{t("forms.col.category")}</th>
                <th>{t("forms.col.structure")}</th>
                <th>{t("forms.col.status")}</th>
                <th>{t("forms.col.revision")}</th>
                <th>{t("forms.col.updated")}</th>
                <th className="forms-actions-col"><span className="sr-only">{t("actions.column")}</span></th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((r) => {
                const sum = definitionSummary(r.definition)
                return (
                  <tr key={r.id}>
                    <td data-label={t("forms.col.title")}><strong className="platform-cell-strong"><bdi>{pickTitle(r, lang)}</bdi></strong></td>
                    <td data-label={t("forms.col.category")}><bdi>{r.category}</bdi></td>
                    <td data-label={t("forms.col.structure")}>{t("forms.summary", sum)}</td>
                    <td data-label={t("forms.col.status")}><StatusBadge status={r.status} /></td>
                    <td data-label={t("forms.col.revision")}>{r.revision}</td>
                    <td data-label={t("forms.col.updated")}>{r.updatedAt ? new Date(r.updatedAt).toLocaleDateString(dateLocale(lang)) : "—"}</td>
                    <td className="platform-actions-cell forms-row-cell" data-label={t("actions.column")}>
                      <div className="platform-actions">
                        <button type="button" className="button-outline" onClick={() => open(r.id)}>{t("forms.open")}</button>
                        {allowedActions(r).edit ? <button type="button" className="button-primary" onClick={() => open(r.id, null, true)}>{t("forms.editQuestions" as never)}</button> : null}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          </div>
        )}
        {hasListContent ? (
          <div className="platform-pagination">
            <span className="platform-muted">
              {rows && rows.length > 0 ? t("forms.page.range", { from: offset + 1, to: offset + rows.length }) : ""}
            </span>
            <div className="platform-actions">
              <button
                type="button"
                className="button-outline"
                disabled={listBusy || offset === 0}
                onClick={() => setOffset((o) => Math.max(0, o - LIST_LIMIT))}
              >
                {t("forms.page.prev")}
              </button>
              <button
                type="button"
                className="button-outline"
                disabled={listBusy || !rows || rows.length < LIST_LIMIT}
                onClick={() => setOffset((o) => o + LIST_LIMIT)}
              >
                {t("forms.page.next")}
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}

function StatusBadge({ status }: { status: string }) {
  const t = useT()
  const tone = status === "published" ? "ux-badge-approved" : status === "in_approval" ? "ux-badge-in-review" : status === "draft" ? "ux-badge-draft" : "ux-badge-returned"
  const Icon = status === "published" ? CheckCircle2 : status === "in_approval" ? Clock : status === "draft" ? FileEdit : ArchiveX
  const label = statusKnown(status) ? t(`forms.status.${status}` as never) : status
  return <span className={`ux-badge ${tone}`}><Icon size={13} aria-hidden="true" />{label}</span>
}

function checkMessage(data: unknown): Msg {
  const first = checkText(data, "en", ((k: string) => k) as never)
  return first && { ...first, make: (lang, t) => checkText(data, lang, t)!.text }
}
function checkText(data: unknown, lang: "en" | "ar", t: (k: never) => string): Msg {
  const c = readCheck(data)
  if (c.kind === "valid") return { tone: "ok", text: t("forms.check.ok" as never), make: (_l, tt) => (tt as never as (k: string, v?: object) => string)("forms.check.ok") }
  if (c.kind === "unclear") return { tone: "warn", text: t("forms.check.unclear" as never), make: (_l, tt) => (tt as never as (k: string, v?: object) => string)("forms.check.unclear") }
  const shown = c.problems.slice(0, 5).map((p) => problemLine(p, lang))
  const more = c.problems.length > 5 ? ` +${c.problems.length - 5}` : ""
  return { tone: "error", text: `${t("forms.check.problems" as never)} ${shown.join("; ")}${more}` }
}
type FailFn = (r: Extract<ApiResult<unknown>, { ok: false }>) => string
type Client = ReturnType<typeof createBackendClient>

function NewForm({ client, tenantId, failText, onCreated, onCancel }: { client: Client; tenantId: string; failText: FailFn; onCreated: (id: string) => void; onCancel: () => void }) {
  const t = useT()
  const [titleEn, setEn] = useState(""); const [titleAr, setAr] = useState(""); const [category, setCategory] = useState("Custom")
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<Msg>(null)
  const input = { titleEn, titleAr, category }
  const problem = checkNewForm(input)
  const localProblem = problem ? t(problem === "title_required" ? "forms.err.titleRequired" : "forms.err.categoryLong") : null

  async function check() {
    if (problem) { setMsg({ tone: "error", text: localProblem!, make: (_l, tt) => (tt as never as (k: string) => string)(problem === "title_required" ? "forms.err.titleRequired" : "forms.err.categoryLong") }); return }
    setBusy(true); setMsg(null)
    const b = buildFormBody(input)
    const r = await client.validateForm({ tenantId, title: b.title, languages: b.languages, definition: b.definition })
    setBusy(false)
    setMsg(r.ok ? checkMessage(r.data) : { tone: "error", text: failText(r), make: failLater(r) })
  }
  async function create() {
    if (problem) { setMsg({ tone: "error", text: localProblem!, make: (_l, tt) => (tt as never as (k: string) => string)(problem === "title_required" ? "forms.err.titleRequired" : "forms.err.categoryLong") }); return }
    setBusy(true); setMsg(null)
    const r = await client.createForm({ tenantId, ...buildFormBody(input) })
    setBusy(false)
    if (r.ok && r.data?.id) { onCreated(r.data.id); return }
    if (r.ok) { setMsg({ tone: "warn", text: t("forms.create.noId"), make: (_l, tt) => (tt as never as (k: string, v?: object) => string)("forms.create.noId") }); return }
    // Unknown outcome on a create: the form may exist. Say so; the list is re-read on close. Never a plain failure.
    setMsg({ tone: isOutcomeUnknown(r) ? "warn" : "error", text: failText(r), make: failLater(r) })
  }
  return (
    <div className="platform-form-body" style={{ marginBottom: 16 }}>
      <label>{t("forms.field.titleEn")}<input value={titleEn} onChange={(e) => setEn(e.target.value)} maxLength={200} dir="ltr" /></label>
      <label>{t("forms.field.titleAr")}<input value={titleAr} onChange={(e) => setAr(e.target.value)} maxLength={200} dir="rtl" /></label>
      <label>{t("forms.field.category")}<input value={category} onChange={(e) => setCategory(e.target.value)} maxLength={100} /></label>
      <Note msg={msg} />
      <div className="platform-actions">
        <button type="button" className="button-outline" disabled={busy} onClick={check}>{t("forms.check")}</button>
        <button type="button" className="button-primary" disabled={busy} onClick={create}>{busy ? t("forms.working") : t("forms.create")}</button>
        <button type="button" className="button-outline" disabled={busy} onClick={onCancel}>{t("companies.cancel")}</button>
      </div>
    </div>
  )
}

function FormDetail({ userId, row, openId, client, tenantId, lang, failText, onBack, onChanged, onOpen, initialMsg, autoEdit }: { userId: string | null; row: FormRow | undefined; openId: string; client: Client; tenantId: string; lang: "en" | "ar"; failText: FailFn; onBack: () => void; onChanged: () => void; onOpen: (id: string, first: Msg) => void; initialMsg: Msg; autoEdit?: boolean }) {
  const t = useT()
  const [fresh, setFresh] = useState<FormRow | undefined>(row)
  const [loading, setLoading] = useState(!row)
  const [msg, setMsg] = useState<Msg>(initialMsg)
  const [busy, setBusy] = useState(false)
  const [en, setEn] = useState(row?.title?.en ?? ""); const [ar, setAr] = useState(row?.title?.ar ?? ""); const [category, setCategory] = useState(row?.category ?? "")
  const [confirmApprove, setConfirmApprove] = useState(false)
  const [building, setBuilding] = useState(false)
  const [versionView, setVersionView] = useState<{ version: number; initial: FormDefinition } | null>(null)
  const [ask, setAsk] = useState<null | "submit" | "return" | "retire">(null)
  const [text, setText] = useState("")
  const [cmpFrom, setCmpFrom] = useState(""); const [cmpTo, setCmpTo] = useState("")
  const [cmpOut, setCmpOut] = useState<string | null>(null)
  const [cmpDetail, setCmpDetail] = useState<ReturnType<typeof readCompareDetail>>(null)
  const [versions, setVersions] = useState<null | { rows: Record<string, unknown>[] }>(null)
  const [missing, setMissing] = useState(false)
  const hadRow = useRef(!!row)
  const savedInBuilderRef = useRef(false)
  // Opened from "Create draft" or the row action: go straight into the builder once the form is loaded and editable.
  const wantBuilder = useRef(!!autoEdit)
  useEffect(() => { if (wantBuilder.current && fresh && allowedActions(fresh).edit) { wantBuilder.current = false; setBuilding(true) } }, [fresh])
  const id = openId

  const read = useCallback(async (formId: string) => {
    const r = await client.getForm(formId)
    if (r.ok) { const f = r.data as FormRow; setFresh(f); setEn(f.title?.en ?? ""); setAr(f.title?.ar ?? ""); setCategory(f.category ?? ""); return f }
    if (!hadRow.current && (r.status === 404 || r.status === 403)) setMissing(true)
    else setMsg({ tone: "error", text: failText(r), make: failLater(r) })
    return undefined
  }, [client, failText])
  useEffect(() => { if (id) { setLoading(true); read(id).finally(() => setLoading(false)) } else setLoading(false) }, [id, read])

  const f0 = fresh ?? row
  const metaDirty = !!f0 && (en !== (f0.title?.en ?? "") || ar !== (f0.title?.ar ?? "") || category !== (f0.category ?? ""))

  const qTitles = useMemo(() => {
    const merged: Record<string, string> = {}
    if (versions?.rows) {
      for (const v of versions.rows) {
        const snap = v.snapshot && typeof v.snapshot === "object" ? (v.snapshot as Record<string, unknown>) : undefined
        Object.assign(merged, questionTitleMap(v.definition ?? snap?.definition ?? snap, lang))
      }
    }
    if (f0) Object.assign(merged, questionTitleMap(f0.definition, lang))
    return merged
  }, [versions, f0, lang])

  const builderInitial = useMemo(() => {
    if (!f0) return undefined
    if (!allowedActions(f0).edit) return toBuilderForm(f0)
    return toBuilderForm({
      ...f0,
      title: { ...(en.trim() ? { en: en.trim() } : {}), ...(ar.trim() ? { ar: ar.trim() } : {}) },
      category: category.trim() || f0.category || "Custom",
    })
  }, [f0, en, ar, category])

  if (missing && !fresh) return <div className="platform-stack"><PortalEmpty titleKey="forms.notFound.title" hintKey="forms.notFound.hint" /><button type="button" className="button-outline" onClick={onBack}>{t("forms.back")}</button></div>
  if (loading && !fresh) return <PortalLoading label={t("forms.loading")} />
  if (!f0) return <div className="platform-stack"><Note msg={msg} /><button type="button" className="button-outline" onClick={onBack}>{t("forms.back" as never)}</button></div>
  const f: FormRow = f0
  const can = allowedActions(f)
  const pending = (k: "submit" | "return" | "retire") => {
    if (k === "submit" && metaDirty) {
      setMsg({ tone: "error", text: t("forms.err.unsavedMeta"), make: (_l, tt) => (tt as never as (key: string) => string)("forms.err.unsavedMeta") })
      return
    }
    setAsk(k); setText(""); setMsg(null); setConfirmApprove(false)
  }
  const sum = definitionSummary(f.definition)

  async function refreshVersionsList() {
    const vr = await client.listFormVersions(f.id)
    if (!vr.ok) return
    const vRows = (Array.isArray(vr.data) ? vr.data : []) as Record<string, unknown>[]
    const nums = versionNumbers(vRows)
    setCmpOut(null); setCmpDetail(null)
    setCmpTo(String(nums[0] ?? "")); setCmpFrom(String(nums[1] ?? nums[0] ?? ""))
    setVersions({ rows: vRows })
  }

  // A write that may or may not have been applied: re-read and compare. Never show "failed" before that.
  async function afterUnknown(applied: (r: { revision?: number; status?: string }) => boolean) {
    setMsg({ tone: "warn", text: t("forms.unknown.checking"), make: (_l, tt) => (tt as never as (k: string, v?: object) => string)("forms.unknown.checking") })
    const v = await verifyAfterUnknown((x) => client.getForm(x) as Promise<ApiResult<{ revision?: number } | undefined>>, f.id, f.revision, applied)
    if (v === "applied") {
      await read(f.id); onChanged()
      if (versions) await refreshVersionsList()
      setMsg({ tone: "ok", text: t("forms.unknown.applied"), make: (_l, tt) => (tt as never as (k: string, v?: object) => string)("forms.unknown.applied") })
    } else if (v === "not_applied") {
      setMsg({ tone: "error", text: t("forms.unknown.notApplied"), make: (_l, tt) => (tt as never as (k: string, v?: object) => string)("forms.unknown.notApplied") })
    } else {
      setMsg({ tone: "warn", text: t("forms.unknown.unsure"), make: (_l, tt) => (tt as never as (k: string, v?: object) => string)("forms.unknown.unsure") })
    }
  }

  async function save() {
    setBusy(true); setMsg(null)
    const title: Record<string, string> = {}
    if (en.trim()) title.en = en.trim(); if (ar.trim()) title.ar = ar.trim()
    if (!Object.keys(title).length) { setBusy(false); setMsg({ tone: "error", text: t("forms.err.titleRequired"), make: (_l, tt) => (tt as never as (k: string, v?: object) => string)("forms.err.titleRequired") }); return }
    const r = await client.saveForm(f.id, { title, category: category.trim() || "Custom", definition: f.definition, languages: Object.keys(title), expectedRevision: f.revision })
    setBusy(false)
    if (r.ok) { await read(f.id); onChanged(); setMsg({ tone: "ok", text: t("forms.saved"), make: (_l, tt) => (tt as never as (k: string, v?: object) => string)("forms.saved") }); return }
    if (isOutcomeUnknown(r)) { await afterUnknown((x) => typeof x.revision === "number" && x.revision > f.revision); return }
    setMsg({ tone: "error", text: failText(r), make: failLater(r) })
  }

  async function saveFromBuilder(form: FormDefinition): Promise<BuilderSaveResult> {
    const expectedRev = Math.max(f.revision, form.revision)
    const body = fromBuilderForm(form, expectedRev)
    if (!Object.keys(body.title).length) return { ok: false, message: t("forms.err.titleRequired") }
    const r = await client.saveForm(f.id, body)
    if (r.ok) {
      savedInBuilderRef.current = true
      const updated = await read(f.id)
      onChanged()
      const serverRev = (r.data as { revision?: unknown } | undefined)?.revision
      const nextRev = updated?.revision ?? (typeof serverRev === "number" ? serverRev : expectedRev + 1)
      return { ok: true, message: t("forms.saved"), revision: nextRev }
    }
    if (isOutcomeUnknown(r)) {
      const verdict = await verifyAfterUnknown(
        (x) => client.getForm(x) as Promise<ApiResult<{ revision?: number } | undefined>>,
        f.id,
        expectedRev,
        (x) => typeof x.revision === "number" && x.revision > expectedRev,
      )
      if (verdict === "applied") {
        savedInBuilderRef.current = true
        const updated = await read(f.id)
        onChanged()
        return { ok: true, message: t("forms.unknown.applied"), revision: updated?.revision }
      }
      if (verdict === "not_applied") return { ok: false, message: t("forms.unknown.notApplied") }
      return { ok: false, message: t("forms.unknown.unsure") }
    }
    return { ok: false, message: failText(r) }
  }

  async function check() {
    setBusy(true); setMsg(null)
    const title: Record<string, string> = {}
    if (en.trim()) title.en = en.trim(); if (ar.trim()) title.ar = ar.trim()
    const r = await client.validateForm({ tenantId, title, languages: Object.keys(title), definition: f.definition })
    setBusy(false)
    setMsg(r.ok ? checkMessage(r.data) : { tone: "error", text: failText(r), make: failLater(r) })
  }

  async function approve() {
    setBusy(true); setMsg(null); setConfirmApprove(false)
    const r = await client.approveForm(f.id, { expectedRevision: f.revision })
    setBusy(false)
    if (r.ok) {
      await read(f.id)
      onChanged()
      if (versions) await refreshVersionsList()
      setMsg({ tone: "ok", text: t("forms.approved", { version: r.data?.version ?? "" }), make: (_l, tt) => (tt as never as (k: string, v?: object) => string)("forms.approved", { version: r.data?.version ?? "" }) })
      return
    }
    if (isOutcomeUnknown(r)) { await afterUnknown((x) => x.status !== undefined && x.status !== "in_approval"); return }
    setMsg({ tone: "error", text: failText(r), make: failLater(r) })
  }

  // submit, return, retire, un-retire: 204 with an empty body. The screen re-reads the form; it never needs a body.
  async function statusWrite(kind: "submit" | "return" | "retire" | "unretire") {
    const note = cleanText(text)
    if ((kind === "submit" || kind === "return" || kind === "retire") && textRequired(text)) {
      setMsg({ tone: "error", text: t(kind === "submit" ? "forms.err.noteRequired" : "forms.err.reasonRequired"), make: (_l, tt) => (tt as never as (k: string) => string)(kind === "submit" ? "forms.err.noteRequired" : "forms.err.reasonRequired") })
      return
    }
    if ((kind === "return" || kind === "retire") && reasonTooShort(text)) {
      setMsg({ tone: "error", text: t("forms.err.reasonShort", { n: MIN_RETIRE_REASON }), make: (_l, tt) => (tt as never as (k: string, v?: object) => string)("forms.err.reasonShort", { n: MIN_RETIRE_REASON }) })
      return
    }
    setBusy(true); setMsg(null)
    const r = kind === "submit" ? await client.submitForm(f.id, { expectedRevision: f.revision, changeNote: note })
      : kind === "return" ? await client.returnForm(f.id, { expectedRevision: f.revision, reason: note })
      : kind === "retire" ? await client.setFormStatus(f.id, { expectedRevision: f.revision, status: "retired", reason: note })
      : await client.setFormStatus(f.id, { expectedRevision: f.revision, status: "published" })
    setBusy(false)
    if (r.ok) { setAsk(null); setText(""); await read(f.id); onChanged(); setMsg({ tone: "ok", text: t(`forms.done.${kind}` as never), make: (_l, tt) => (tt as never as (k: string, v?: object) => string)(`forms.done.${kind}`) }); return }
    if (isOutcomeUnknown(r)) { await afterUnknown(appliedAfter[kind]); return }
    setMsg({ tone: "error", text: failText(r), make: failLater(r) })
  }

  async function clone() {
    setBusy(true); setMsg(null)
    const r = await client.cloneForm(f.id, {})
    setBusy(false)
    if (r.ok && r.data?.id) { onChanged(); onOpen(r.data.id, { tone: "ok", text: t("forms.cloned"), make: (_l, tt) => (tt as never as (k: string, v?: object) => string)("forms.cloned") }); return }
    if (r.ok) { onChanged(); setMsg({ tone: "warn", text: t("forms.create.noId"), make: (_l, tt) => (tt as never as (k: string, v?: object) => string)("forms.create.noId") }); return }
    // Unknown outcome on a clone: a copy may exist. Do not resend; point to the list.
    if (isOutcomeUnknown(r)) { onChanged(); setMsg({ tone: "warn", text: t("forms.clone.unsure"), make: (_l, tt) => (tt as never as (k: string, v?: object) => string)("forms.clone.unsure") }); return }
    setMsg({ tone: "error", text: failText(r), make: failLater(r) })
  }

  async function compare() {
    if (!cmpFrom || !cmpTo) return
    if (cmpFrom === cmpTo) {
      setCmpOut(null)
      setCmpDetail(null)
      setMsg({ tone: "error", text: t("forms.compare.pickDifferent"), make: (_l, tt) => (tt as never as (k: string) => string)("forms.compare.pickDifferent") })
      return
    }
    setBusy(true); setMsg(null); setCmpOut(null); setCmpDetail(null)
    const r = await client.compareForm(f.id, { from: cmpFrom, to: cmpTo })
    setBusy(false)
    if (!r.ok) { setMsg({ tone: "error", text: failText(r), make: failLater(r) }); return }
    const v = readCompare(r.data)
    setCmpDetail(v === "different" ? readCompareDetail(r.data) : null)
    setCmpOut(t(v === "same" ? "forms.compare.same" : v === "different" ? "forms.compare.different" : "forms.compare.unreadable"))
  }

  async function showVersions() {
    if (versions) { setVersions(null); return }
    setBusy(true); setMsg(null)
    const r = await client.listFormVersions(f.id)
    setBusy(false)
    if (r.ok) {
      const vRows = (Array.isArray(r.data) ? r.data : []) as Record<string, unknown>[]
      const nums = versionNumbers(vRows)
      setCmpOut(null); setCmpDetail(null)
      setCmpTo(String(nums[0] ?? "")); setCmpFrom(String(nums[1] ?? nums[0] ?? ""))
      setVersions({ rows: vRows })
    } else {
      setMsg({ tone: "error", text: failText(r), make: failLater(r) })
    }
  }

  async function viewVersion(vNum: number) {
    setBusy(true); setMsg(null)
    const r = await client.getFormVersion(f.id, vNum)
    setBusy(false)
    if (!r.ok) { setMsg({ tone: "error", text: failText(r), make: failLater(r) }); return }
    const raw = (r.data && typeof r.data === "object" ? r.data : {}) as Record<string, unknown>
    const nested = raw.snapshot && typeof raw.snapshot === "object" ? (raw.snapshot as Record<string, unknown>) : raw
    const definition = (
      nested.definition && typeof nested.definition === "object"
        ? nested.definition
        : Array.isArray(nested.sections) || Array.isArray(nested.questions)
          ? nested
          : {}
    ) as Record<string, unknown>
    const snapshotRow: Pick<FormRow, "id" | "title" | "category" | "revision" | "definition"> = {
      id: typeof raw.id === "string" && raw.id ? raw.id : f.id,
      title: (nested.title && typeof nested.title === "object"
        ? nested.title
        : raw.title && typeof raw.title === "object"
          ? raw.title
          : f.title) as Record<string, string>,
      category:
        typeof nested.category === "string" && nested.category
          ? nested.category
          : typeof raw.category === "string" && raw.category
            ? raw.category
            : f.category,
      revision: typeof raw.revision === "number" ? raw.revision : typeof raw.version === "number" ? raw.version : vNum,
      definition,
    }
    setVersionView({ version: vNum, initial: toBuilderForm(snapshotRow) })
  }

  if (versionView) {
    return (
      <InspectionBuilder
        key={`${f.id}:v${versionView.version}`}
        initial={versionView.initial}
        language={lang}
        status={f.status}
        readOnly
        banner={t("forms.versions.viewing", { version: versionView.version })}
        onClose={() => setVersionView(null)}
      />
    )
  }

  if (building && builderInitial) {
    return (
      <InspectionBuilder
        key={f.id}
        initial={builderInitial}
        language={lang}
        status={f.status}
        readOnly={!can.edit}
        onClose={() => {
          setBuilding(false)
          if (can.edit && (savedInBuilderRef.current || !metaDirty)) {
            void read(f.id)
          }
        }}
        onSave={can.edit ? saveFromBuilder : undefined}
      />
    )
  }

  return (
    <div className="panel platform-panel">
      <div className="panel-header">
        <div>
          <h2><bdi>{pickTitle(f, lang)}</bdi></h2>
          <div className="platform-muted"><StatusBadge status={f.status} /> · {t("forms.col.revision")} {f.revision} · {t("forms.summary", { sections: sum.sections, questions: sum.questions })}</div>
        </div>
        <button type="button" className="button-outline" onClick={onBack}>{t("forms.back")}</button>
      </div>
      <Note msg={msg} />
      <div className="platform-form-body">
        {f.status === "draft" && f.returnReason ? (
          <div className="lc-banner lc-warn" role="status">
            <strong>{t("forms.returnReason")}:</strong> <bdi>{f.returnReason}</bdi>
          </div>
        ) : null}
        <label>{t("forms.field.titleEn")}<input value={en} onChange={(e) => setEn(e.target.value)} maxLength={200} dir="ltr" disabled={!can.edit || busy} /></label>
        <label>{t("forms.field.titleAr")}<input value={ar} onChange={(e) => setAr(e.target.value)} maxLength={200} dir="rtl" disabled={!can.edit || busy} /></label>
        <label>{t("forms.field.category")}<input value={category} onChange={(e) => setCategory(e.target.value)} maxLength={100} disabled={!can.edit || busy} /></label>
        {!can.edit ? <p className="platform-muted">{t("forms.readonly")}</p> : null}
        <div className="platform-actions">
          {can.edit ? <button type="button" className="button-primary" disabled={busy} onClick={save}>{busy ? t("forms.working") : t("forms.save")}</button> : null}
          {can.edit ? (
            <button type="button" className="button-outline" disabled={busy} onClick={() => { savedInBuilderRef.current = false; setBuilding(true) }}>
              {t("forms.editQuestions" as never)}
            </button>
          ) : (
            <button type="button" className="button-outline" disabled={busy} onClick={() => setBuilding(true)}>
              {t("forms.previewQuestions")}
            </button>
          )}
          {can.validate ? <button type="button" className="button-outline" disabled={busy} onClick={check}>{t("forms.check")}</button> : null}
          {can.submit && !ask ? <button type="button" className="button-primary" disabled={busy} onClick={() => pending("submit")}>{t("forms.submit")}</button> : null}
          {can.returnBack && !ask && !confirmApprove ? <button type="button" className="button-outline" disabled={busy} onClick={() => pending("return")}>{t("forms.return")}</button> : null}
          {can.retire && !ask ? <button type="button" className="button-outline" disabled={busy} onClick={() => pending("retire")}>{t("forms.retire")}</button> : null}
          {can.unretire ? <button type="button" className="button-primary" disabled={busy} onClick={() => statusWrite("unretire")}>{t("forms.unretire")}</button> : null}
          {can.approve && !isOwnWork(f, userId) && !confirmApprove && !ask ? <button type="button" className="button-primary" disabled={busy} onClick={() => setConfirmApprove(true)}>{t("forms.approve")}</button> : null}
          {can.approve && !isOwnWork(f, userId) && confirmApprove ? <><button type="button" className="button-primary" disabled={busy} onClick={approve}>{t("forms.approve.confirm")}</button><button type="button" className="button-outline" onClick={() => setConfirmApprove(false)}>{t("companies.cancel")}</button></> : null}
        </div>
        {ask ? (
          <div className="platform-form-body">
            <label>{t(ask === "submit" ? "forms.note.label" : "forms.reason.label")}<textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} disabled={busy} /></label>
            <div className="platform-actions">
              <button type="button" className="button-primary" disabled={busy} onClick={() => statusWrite(ask)}>{busy ? t("forms.working") : t(`forms.${ask}.confirm` as never)}</button>
              <button type="button" className="button-outline" disabled={busy} onClick={() => { setAsk(null); setText("") }}>{t("companies.cancel")}</button>
            </div>
          </div>
        ) : null}
        <div className="platform-actions">
          {can.clone ? <button type="button" className="button-outline" disabled={busy} onClick={clone}>{t("forms.clone")}</button> : null}
          {can.versions ? <button type="button" className="button-outline" disabled={busy} onClick={showVersions}>{versions ? t("forms.versions.hide") : t("forms.versions")}</button> : null}
        </div>
        {versions ? (versions.rows.length === 0 ? <p className="platform-muted">{t("forms.versions.none")}</p> : (
          <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t("forms.versions.version")}</th>
                <th>{t("forms.versions.note")}</th>
                <th>{t("forms.versions.published")}</th>
                <th className="forms-actions-col"><span className="sr-only">{t("actions.column")}</span></th>
              </tr>
            </thead>
            <tbody>{versions.rows.map((v, i) => {
              const vNum = typeof v.version === "number" && Number.isInteger(v.version) ? v.version : null
              return (
                <tr key={String(v.id ?? i)}>
                  <td data-label={t("forms.versions.version")}>{String(v.version ?? "—")}</td>
                  <td data-label={t("forms.versions.note")}><bdi>{typeof v.changeNote === "string" && v.changeNote ? v.changeNote : "—"}</bdi></td>
                  <td data-label={t("forms.versions.published")}>{typeof v.publishedAt === "string" ? new Date(v.publishedAt).toLocaleDateString(dateLocale(lang)) : "—"}</td>
                  <td className="platform-actions-cell" data-label={t("actions.column")}>
                    {vNum !== null ? (
                      <button type="button" className="button-outline" disabled={busy} onClick={() => viewVersion(vNum)}>
                        {t("forms.versions.view")}
                      </button>
                    ) : null}
                  </td>
                </tr>
              )
            })}</tbody>
          </table>
          </div>
        )) : null}
        {versions && versionNumbers(versions.rows).length > 0 ? (
          <div className="platform-actions">
            <label>{t("forms.compare.from")}<select value={cmpFrom} onChange={(e) => { setCmpFrom(e.target.value); setCmpOut(null); setCmpDetail(null) }}>{versionNumbers(versions.rows).map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
            <label>{t("forms.compare.to")}<select value={cmpTo} onChange={(e) => { setCmpTo(e.target.value); setCmpOut(null); setCmpDetail(null) }}>{versionNumbers(versions.rows).map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
            <button type="button" className="button-outline" disabled={busy || !cmpFrom || !cmpTo} onClick={compare}>{t("forms.compare")}</button>
          </div>
        ) : null}
        {cmpOut ? <p className="platform-muted" role="status"><strong>{cmpOut}</strong></p> : null}
        {cmpDetail ? (
          <ul className="platform-muted" dir="auto">
            {([["added", "forms.compare.added"], ["removed", "forms.compare.removed"], ["changed", "forms.compare.changed"]] as const)
              .filter(([k]) => cmpDetail[k].length)
              .map(([k, key]) => (
                <li key={k}>
                  {t(key as never)}{" "}
                  {cmpDetail[k].map((qId, idx) => (
                    <span key={qId}>
                      {idx > 0 ? ", " : null}
                      {qTitles[qId] ? <><bdi>{qTitles[qId]}</bdi> (<span dir="ltr">{qId}</span>)</> : <span dir="ltr">{qId}</span>}
                    </span>
                  ))}
                </li>
              ))}
          </ul>
        ) : null}
      </div>
    </div>
  )
}
