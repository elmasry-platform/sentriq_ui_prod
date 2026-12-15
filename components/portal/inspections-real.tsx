"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ArrowLeft, ArrowRight, Check, ChevronLeft, ChevronRight, Flag } from "lucide-react"
import {
  answersArrayToMap,
  buildAnswersOp,
  buildStartOp,
  buildSubmitOps,
  canEditInspection,
  canReviewInspection,
  changedQuestions,
  charCount,
  clampReply,
  computeCalculatedAnswer,
  extractSiteIds,
  extractTemplateFromServer,
  filterInspectionRows,
  findingStatusText,
  formatAnswerDisplay,
  formatAnswerError,
  historyEventText,
  INSPECTION_LIST_LIMIT,
  inspectSyncResult,
  isOutcomeUnknown,
  isSelfInspection,
  latestReturnedContext,
  mapToAnswersArray,
  MAX_REPLY_LENGTH,
  MIN_RETURN_REASON_LENGTH,
  missingRequiredQuestionIds,
  pickLocalizedText,
  pickTitle,
  priorityText,
  resubmitCheck,
  serverErrorText,
  verifyInspectionAfterUnknown,
  type ApiResult,
  type FormDefinition,
  type FormRow,
  type InspectionDetail,
  type InspectionFinding,
  type InspectionHistoryEvent,
  type InspectionListItem,
  type InspectionReview,
  type InspectionStatus,
  type Lang,
  type ReturnAnswer,
} from "@/lib/inspections/backend-inspections"
import { evaluateConditions, getQuestionRuntimeStates, type Question } from "@/lib/forms/domain"
import { failMessage } from "@/lib/forms/fail-text"
import { publishedFormsOnly, publishedFormsQuery } from "@/lib/inspections/published-forms"
import { getCapabilities, select } from "@/lib/portal/api"
import { memberLabel, memberNameMap, siteLabel, siteNameMap, siteOptions, type DirectoryMember, type DirectorySite } from "@/lib/portal/directory"
import type { PortalRole } from "@/lib/portal/identity"
import { dateLocale, friendlyErrorLang, usePortalLang, useT, type CopyKey } from "@/lib/portal/i18n"
import { BACKEND_URL } from "@/lib/portal/supabase"
import { localDigits, normalizeNumberInput } from "@/lib/sentriq/format"
import { createBackendClient } from "@/lib/server/client"
import { IsoDateInput } from "@/components/sentriq/iso-date-input"
import { PriorityBadge, StatusBadge } from "@/components/sentriq/states"
import { PortalEmpty, PortalError, PortalLoading } from "./states"

type Client = ReturnType<typeof createBackendClient>
type FailFn = (r: Extract<ApiResult<unknown>, { ok: false }>) => string
type Msg = {
  tone: "ok" | "warn" | "error"
  text: string
  make?: (lang: Lang, tt: (key: CopyKey, vars?: Record<string, string | number>) => string) => string
} | null

type MemberRow = {
  id: string
  membershipId: string
  role: string
  status: string
  displayName: string | null
  email: string | null
}

type StatusFilter = "all" | InspectionStatus
type DetailTab = "questions" | "reviews" | "findings" | "history"

const STATUS_FILTERS: readonly StatusFilter[] = ["all", "draft", "submitted", "in_review", "returned", "approved"]
const KNOWN_STATUSES = new Set<string>(["draft", "submitted", "in_review", "returned", "approved", "rejected"])
const KNOWN_STAGES = new Set<string>(["reviewer_1", "reviewer_2", "final_reviewer"])
const GROUPED_OR_PLACEHOLDER_TYPES = new Set<string>(["boolean", "single_select", "multi_select", "photo", "file"])

const failLater = (r: Extract<ApiResult<unknown>, { ok: false }>) => (lang: Lang) => failMessage(r, lang)

function Note({ msg }: { msg: Msg }) {
  const t = useT()
  const lang = usePortalLang()
  if (!msg) return null
  const text = msg.make ? msg.make(lang, t) : msg.text
  return msg.tone === "error" ? (
    <p className="inspection-alert" role="alert" dir="auto">
      {text}
    </p>
  ) : (
    <p className="platform-muted" role="status" dir="auto">
      <strong>{text}</strong>
    </p>
  )
}

function statusCopyKey(status: string): CopyKey | null {
  if (!KNOWN_STATUSES.has(status)) return null
  return `inspections.status.${status}` as CopyKey
}

function stageCopyKey(stage: string | null | undefined): CopyKey | null {
  if (!stage || !KNOWN_STAGES.has(stage)) return null
  return `inspections.stage.${stage}` as CopyKey
}

function orderedSectionsAndQuestions(form: FormDefinition) {
  const byId = new Map(form.questions.map((q) => [q.id, q]))
  return form.sections.map((section) => {
    const listed = section.questionIds.map((id) => byId.get(id)).filter((q): q is Question => Boolean(q))
    const fallback = listed.length > 0 ? listed : form.questions.filter((q) => q.sectionId === section.id)
    return { section, questions: fallback }
  })
}

function toDateTimeInputValue(val: unknown): string {
  if (typeof val !== "string" || !val) return ""
  const m = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.exec(val)
  return m ? m[0] : val
}

function findingBadgeTone(status: InspectionFinding["status"]): string {
  if (status === "resolved") return "approved"
  if (status === "action_created") return "in_review"
  return "returned"
}

export function InspectionsReal({
  accessToken,
  tenantId,
  userId,
  membershipId,
  role,
}: {
  accessToken: string
  tenantId: string
  userId: string
  membershipId?: string | null
  role: PortalRole
}) {
  const t = useT()
  const lang = usePortalLang()

  const tokenRef = useRef(accessToken)
  tokenRef.current = accessToken
  const langRef = useRef(lang)
  langRef.current = lang

  const client = useMemo(() => createBackendClient({ baseUrl: BACKEND_URL, getToken: () => tokenRef.current }), [])
  const failText = useCallback<FailFn>((r) => failMessage(r, langRef.current), [])

  const [capsSiteIds, setCapsSiteIds] = useState<string[]>([])
  const [observedSiteIds, setObservedSiteIds] = useState<string[]>([])
  const [resolvedMembershipId, setResolvedMembershipId] = useState<string | null>(membershipId ?? null)
  const [capsError, setCapsError] = useState<unknown>(null)
  // Names for the ids the read routes return. Both reads are best effort: an empty or failed one
  // leaves every screen on the id it shows today, never on a blank or a broken row.
  const [sites, setSites] = useState<DirectorySite[] | null>(null)
  const [directory, setDirectory] = useState<DirectoryMember[] | null>(null)

  const [rows, setRows] = useState<InspectionListItem[] | null>(null)
  const [listError, setListError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")
  const [siteFilter, setSiteFilter] = useState("")
  const [search, setSearch] = useState("")
  const [offset, setOffset] = useState(0)

  const [starting, setStarting] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [msg, setMsg] = useState<Msg>(null)
  const [openMsg, setOpenMsg] = useState<Msg>(null)

  useEffect(() => {
    setResolvedMembershipId((prev) => prev ?? membershipId ?? null)
  }, [membershipId])

  useEffect(() => {
    let active = true
    setCapsError(null)
    getCapabilities(tokenRef.current, tenantId)
      .then((caps) => {
        if (!active) return
        setCapsSiteIds(Array.isArray(caps.membership?.siteIds) ? caps.membership.siteIds : [])
        setResolvedMembershipId(caps.membership?.id ?? membershipId ?? null)
      })
      .catch((e) => {
        if (!active) return
        setCapsSiteIds([])
        setResolvedMembershipId(membershipId ?? null)
        setCapsError(e)
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId])

  useEffect(() => {
    let active = true
    client
      .listAllSites(tenantId)
      .then((r) => {
        if (active) setSites(r.ok && Array.isArray(r.data) ? r.data : [])
      })
      .catch(() => {
        if (active) setSites([])
      })
    select<DirectoryMember[]>(
      "v_memberships",
      { workspaceId: `eq.${tenantId}`, status: "eq.active", select: "id,membershipId,role,status,displayName,email" },
      tokenRef.current,
    )
      .then((list) => {
        if (active) setDirectory(Array.isArray(list) ? list : [])
      })
      .catch(() => {
        if (active) setDirectory([])
      })
    return () => {
      active = false
    }
  }, [client, tenantId])

  useEffect(() => {
    const syncFromUrl = () => {
      const id = new URLSearchParams(window.location.search).get("id")
      setOpenId(id)
      setOpenMsg(null)
    }
    syncFromUrl()
    window.addEventListener("popstate", syncFromUrl)
    return () => window.removeEventListener("popstate", syncFromUrl)
  }, [])

  const navigateInspection = useCallback((id: string | null, first: Msg = null) => {
    setOpenId(id)
    setMsg(null)
    setOpenMsg(first)
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search)
      if (id) params.set("id", id)
      else params.delete("id")
      const qs = params.toString()
      const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ""}`
      const currentUrl = `${window.location.pathname}${window.location.search}`
      if (nextUrl !== currentUrl) {
        window.history.pushState({ id }, "", nextUrl)
      }
    }
  }, [])

  useEffect(() => {
    let active = true
    setListError(null)
    client
      .listInspections({
        tenantId,
        ...(statusFilter !== "all" ? { status: statusFilter } : {}),
        ...(siteFilter ? { siteId: siteFilter } : {}),
        limit: String(INSPECTION_LIST_LIMIT),
        offset: String(offset),
      })
      .then((r) => {
        if (!active) return
        if (r.ok) {
          const items = Array.isArray(r.data) ? r.data : []
          setRows(items)
          setObservedSiteIds((prev) => extractSiteIds([], items, prev))
        } else {
          setListError(failText(r))
        }
      })
    return () => {
      active = false
    }
  }, [client, tenantId, statusFilter, siteFilter, offset, tick, failText])

  const reload = useCallback(() => {
    setRows(null)
    setTick((v) => v + 1)
  }, [])

  const refresh = useCallback(() => {
    setTick((v) => v + 1)
  }, [])

  const allSiteIds = useMemo(
    () => extractSiteIds(capsSiteIds, rows ?? [], observedSiteIds),
    [capsSiteIds, rows, observedSiteIds],
  )
  const siteNames = useMemo(() => siteNameMap(sites), [sites])
  const memberNames = useMemo(() => memberNameMap(directory), [directory])

  if (openId) {
    const currentRow = rows?.find((r) => r.id === openId)
    return (
      <InspectionDetailView
        key={openId}
        openId={openId}
        row={currentRow}
        client={client}
        tokenRef={tokenRef}
        langRef={langRef}
        tenantId={tenantId}
        userId={userId}
        membershipId={resolvedMembershipId}
        role={role}
        siteNames={siteNames}
        memberNames={memberNames}
        failText={failText}
        initialMsg={openMsg}
        onBack={() => {
          navigateInspection(null)
          refresh()
        }}
        onChanged={refresh}
      />
    )
  }

  if (listError) return <PortalError message={listError} onRetry={reload} />
  if (!rows) return <PortalLoading label={t("inspections.loading")} />

  const visibleRows = filterInspectionRows(rows, search)
  const fromCount = rows.length > 0 ? offset + 1 : 0
  const toCount = offset + rows.length

  return (
    <div className="platform-stack">
      <div className="panel platform-panel">
        <div className="panel-header">
          <div>
            <h2>{t("inspections.title")}</h2>
            <p className="platform-muted">{t("inspections.subtitle")}</p>
          </div>
          <button
            type="button"
            className="button-primary"
            onClick={() => {
              setStarting((v) => !v)
              setMsg(null)
            }}
          >
            {t("inspections.new")}
          </button>
        </div>

        <Note msg={msg} />
        {capsError ? (
          <p className="platform-muted" role="status" dir="auto" style={{ paddingInline: 16 }}>
            {friendlyErrorLang(lang, capsError)}
          </p>
        ) : null}

        {starting ? (
          <StartInspectionForm
            client={client}
            tenantId={tenantId}
            capsSiteIds={capsSiteIds}
            sites={sites ?? []}
            discoveredSiteIds={allSiteIds}
            failText={failText}
            onStarted={(newId, first) => {
              setStarting(false)
              refresh()
              navigateInspection(newId, first)
            }}
            onCancel={() => setStarting(false)}
          />
        ) : null}

        <div className="platform-filter-bar">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("inspections.search")}
            aria-label={t("inspections.search")}
          />
          <div className="inspection-filter-tabs" role="group" aria-label={t("inspections.col.status")}>
            {STATUS_FILTERS.map((s) => (
              <button
                key={s}
                type="button"
                className={statusFilter === s ? "active" : ""}
                aria-pressed={statusFilter === s}
                onClick={() => {
                  setStatusFilter(s)
                  setOffset(0)
                }}
              >
                {t(`inspections.status.${s}` as CopyKey)}
              </button>
            ))}
          </div>
          <select
            aria-label={t("inspections.siteFilter")}
            value={siteFilter}
            onChange={(e) => {
              setSiteFilter(e.target.value)
              setOffset(0)
            }}
          >
            <option value="">{t("inspections.allSites")}</option>
            {allSiteIds.map((sid) => (
              <option key={sid} value={sid}>
                {`\u2068${siteLabel(siteNames, sid)}\u2069`}
              </option>
            ))}
          </select>
        </div>

        {visibleRows.length === 0 ? (
          rows.length > 0 || statusFilter !== "all" || siteFilter !== "" || search.trim() !== "" ? (
            <PortalEmpty
              title={lang === "ar" ? "لا توجد عمليات تفتيش مطابقة" : "No matching inspections"}
              hint={lang === "ar" ? "غيّر الفلتر أو امسح البحث لعرض النتائج." : "Adjust filters or clear search to view inspections."}
              action={
                <button
                  type="button"
                  className="button-outline"
                  onClick={() => {
                    setSearch("")
                    setStatusFilter("all")
                    setSiteFilter("")
                    setOffset(0)
                  }}
                >
                  {lang === "ar" ? "مسح التصفية" : "Clear filters"}
                </button>
              }
            />
          ) : (
            <PortalEmpty titleKey="inspections.empty.title" hintKey="inspections.empty.hint" />
          )
        ) : (
          <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">{t("inspections.col.title")}</th>
                <th scope="col">{t("inspections.col.status")}</th>
                <th scope="col">{t("inspections.col.stage")}</th>
                <th scope="col">{t("inspections.col.site")}</th>
                <th scope="col">{t("inspections.col.revision")}</th>
                <th scope="col">{t("inspections.col.updated")}</th>
                <th scope="col">
                  <span className="sr-only">{t("inspections.col.actions")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((r) => {
                const sKey = statusCopyKey(r.status)
                const stKey = stageCopyKey(r.currentStage)
                return (
                  <tr key={r.id}>
                    <td className="cell-wrap" data-label={t("inspections.col.title")}>
                      <strong className="platform-cell-strong">
                        <bdi>{r.title || "—"}</bdi>
                      </strong>
                    </td>
                    <td data-label={t("inspections.col.status")}>
                      <StatusBadge status={r.status} label={sKey ? t(sKey) : r.status} />
                    </td>
                    <td data-label={t("inspections.col.stage")}>
                      {stKey ? t(stKey) : r.currentStage ? r.currentStage : "—"}
                    </td>
                    <td data-label={t("inspections.col.site")}>
                      <bdi>{siteLabel(siteNames, r.siteId)}</bdi>
                    </td>
                    <td data-label={t("inspections.col.revision")}>{localDigits(String(r.revision), lang)}</td>
                    <td data-label={t("inspections.col.updated")}>
                      {r.updatedAt ? new Date(r.updatedAt).toLocaleDateString(dateLocale(lang)) : "—"}
                    </td>
                    <td className="platform-actions-cell" data-label={t("inspections.col.actions")}>
                      <button type="button" className="button-outline" onClick={() => navigateInspection(r.id)}>
                        {t("inspections.open")}
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          </div>
        )}

        <div className="platform-pagination">
          <span className="platform-muted">
            {rows.length > 0
              ? t("forms.page.range", {
                  from: localDigits(String(fromCount), lang),
                  to: localDigits(String(toCount), lang),
                })
              : localDigits("0", lang)}
          </span>
          <div className="platform-actions">
            <button
              type="button"
              className="button-outline"
              disabled={offset === 0}
              onClick={() => setOffset((o) => Math.max(0, o - INSPECTION_LIST_LIMIT))}
            >
              {t("forms.page.prev")}
            </button>
            <button
              type="button"
              className="button-outline"
              disabled={rows.length < INSPECTION_LIST_LIMIT}
              onClick={() => setOffset((o) => o + INSPECTION_LIST_LIMIT)}
            >
              {t("forms.page.next")}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function StartInspectionForm({
  client,
  tenantId,
  capsSiteIds,
  sites,
  discoveredSiteIds,
  failText,
  onStarted,
  onCancel,
}: {
  client: Client
  tenantId: string
  capsSiteIds: string[]
  sites: DirectorySite[]
  discoveredSiteIds: string[]
  failText: FailFn
  onStarted: (inspectionId: string, msg?: Msg) => void
  onCancel: () => void
}) {
  const t = useT()
  const lang = usePortalLang()

  const [forms, setForms] = useState<FormRow[] | null>(null)
  const [formsErr, setFormsErr] = useState<Msg>(null)
  const [templateId, setTemplateId] = useState("")
  const [siteId, setSiteId] = useState(capsSiteIds[0] ?? "")
  const [title, setTitle] = useState("")
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<Msg>(null)

  // Named sites when GET /v1/sites answered, the capability ids when it did not.
  const siteChoices = useMemo(() => siteOptions(sites, capsSiteIds), [sites, capsSiteIds])

  useEffect(() => {
    if (siteChoices.length > 0 && !siteId) {
      setSiteId(siteChoices[0].id)
    }
  }, [siteChoices, siteId])

  useEffect(() => {
    let active = true
    setFormsErr(null)
    client.listForms(publishedFormsQuery(tenantId)).then((r) => {
      if (!active) return
      if (r.ok) {
        const list = publishedFormsOnly((Array.isArray(r.data) ? r.data : []) as FormRow[])
        setForms(list)
        if (list.length > 0) setTemplateId((prev) => prev || list[0].id)
      } else {
        setForms([])
        setFormsErr({ tone: "error", text: failText(r), make: failLater(r) })
      }
    })
    return () => {
      active = false
    }
  }, [client, tenantId, failText])

  async function start(e: React.FormEvent) {
    e.preventDefault()
    const cleanSite = siteId.trim()
    if (!templateId || !cleanSite) return
    setBusy(true)
    setMsg(null)
    const { inspectionId, op } = buildStartOp({
      tenantId,
      templateId,
      siteId: cleanSite,
      title,
    })
    const r = await client.sync({ tenantId, ops: [op] })
    if (!r.ok) {
      if (isOutcomeUnknown(r)) {
        setMsg({
          tone: "warn",
          text: t("inspections.unknown.checking"),
          make: (_l, tt) => tt("inspections.unknown.checking"),
        })
        const verdict = await verifyInspectionAfterUnknown(
          (id) => client.getInspection(id),
          inspectionId,
          0,
          (row) => Boolean(row && typeof row.revision === "number"),
        )
        setBusy(false)
        if (verdict === "applied") {
          onStarted(inspectionId, {
            tone: "ok",
            text: t("inspections.unknown.applied"),
            make: (_l, tt) => tt("inspections.unknown.applied"),
          })
          return
        }
        if (verdict === "not_applied") {
          setMsg({
            tone: "error",
            text: t("inspections.unknown.notApplied"),
            make: (_l, tt) => tt("inspections.unknown.notApplied"),
          })
          return
        }
        setMsg({
          tone: "warn",
          text: t("inspections.unknown.unsure"),
          make: (_l, tt) => tt("inspections.unknown.unsure"),
        })
        return
      }
      setBusy(false)
      setMsg({ tone: "error", text: failText(r), make: failLater(r) })
      return
    }

    const inspected = inspectSyncResult(r.data)
    setBusy(false)
    if (!inspected.ok) {
      setMsg({
        tone: "error",
        text: serverErrorText(inspected.reason, lang),
        make: (l) => serverErrorText(inspected.reason, l),
      })
      return
    }
    onStarted(inspected.inspectionId ?? inspectionId)
  }

  return (
    <form className="platform-form-body" onSubmit={start} style={{ borderTop: "1px solid var(--border)" }}>
      <h3>{t("inspections.start.heading")}</h3>
      <Note msg={formsErr} />
      <Note msg={msg} />
      {forms === null ? (
        <p className="platform-muted">{t("inspections.loading")}</p>
      ) : forms.length === 0 ? (
        <div className="platform-stack">
          <p className="platform-muted" role="status">
            {t("inspections.start.noPublished")}
          </p>
          <div>
            <button type="button" className="button-outline" onClick={onCancel}>
              {t("inspections.cancel")}
            </button>
          </div>
        </div>
      ) : (
        <>
          <label>
            {t("inspections.start.template")}
            <select
              value={templateId}
              onChange={(e) => setTemplateId(e.target.value)}
              disabled={busy}
              required
            >
              {forms.map((f) => (
                <option key={f.id} value={f.id}>
                  {`\u2068${pickTitle(f, lang)}\u2069`}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("inspections.start.site")}
            {siteChoices.length > 0 ? (
              <select value={siteId} onChange={(e) => setSiteId(e.target.value)} disabled={busy} required>
                {siteChoices.map((choice) => (
                  <option key={choice.id} value={choice.id}>
                    {`\u2068${choice.label}\u2069`}
                  </option>
                ))}
              </select>
            ) : (
              <>
                <input
                  type="text"
                  dir="ltr"
                  list="inspections-site-datalist"
                  value={siteId}
                  onChange={(e) => setSiteId(e.target.value)}
                  placeholder={t("inspections.start.sitePlaceholder")}
                  disabled={busy}
                  required
                />
                {discoveredSiteIds.length > 0 ? (
                  <datalist id="inspections-site-datalist">
                    {discoveredSiteIds.map((sid) => (
                      <option key={sid} value={sid} />
                    ))}
                  </datalist>
                ) : null}
                <small className="platform-muted">{t("inspections.start.siteHint")}</small>
              </>
            )}
          </label>
          <label>
            {t("inspections.start.title")}
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={300}
              disabled={busy}
            />
          </label>
          <div className="platform-actions">
            <button
              type="submit"
              className="button-primary"
              disabled={busy || !templateId || !siteId.trim()}
            >
              {busy ? t("inspections.working") : t("inspections.start.submit")}
            </button>
            <button type="button" className="button-outline" disabled={busy} onClick={onCancel}>
              {t("inspections.cancel")}
            </button>
          </div>
        </>
      )}
    </form>
  )
}

function InspectionDetailView({
  openId,
  row,
  client,
  tokenRef,
  langRef,
  tenantId,
  userId,
  membershipId,
  role,
  siteNames,
  memberNames,
  failText,
  initialMsg,
  onBack,
  onChanged,
}: {
  openId: string
  row: InspectionListItem | undefined
  client: Client
  tokenRef: { current: string }
  langRef: { current: Lang }
  tenantId: string
  userId: string
  membershipId: string | null
  role: PortalRole
  siteNames: Map<string, string>
  memberNames: Map<string, string>
  failText: FailFn
  initialMsg: Msg
  onBack: () => void
  onChanged: () => void
}) {
  const t = useT()
  const lang = usePortalLang()
  const rtl = lang === "ar"

  const [detail, setDetail] = useState<InspectionDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [missing, setMissing] = useState(false)
  const [loadErr, setLoadErr] = useState<Msg>(null)
  const [msg, setMsg] = useState<Msg>(initialMsg)

  const [formDef, setFormDef] = useState<FormDefinition | null>(null)
  const [templateMsg, setTemplateMsg] = useState<Msg>(null)

  const [reviews, setReviews] = useState<InspectionReview[]>([])
  const [reviewsErr, setReviewsErr] = useState<Msg>(null)
  const [findings, setFindings] = useState<InspectionFinding[]>([])
  const [findingsErr, setFindingsErr] = useState<Msg>(null)
  const [history, setHistory] = useState<InspectionHistoryEvent[]>([])
  const [historyErr, setHistoryErr] = useState<Msg>(null)
  const [historyUnavailable, setHistoryUnavailable] = useState(false)

  const [tab, setTab] = useState<DetailTab>("questions")

  // Runner state
  const [answers, setAnswers] = useState<Record<string, unknown>>({})
  const [returnedBaseline, setReturnedBaseline] = useState<ReturnAnswer[]>([])
  const [dirty, setDirty] = useState(false)
  const [touched, setTouched] = useState<Set<string>>(() => new Set())
  const [attempted, setAttempted] = useState(false)
  const [reply, setReply] = useState("")
  const [busy, setBusy] = useState(false)

  // Review panel state
  const [confirmApprove, setConfirmApprove] = useState(false)
  const [returning, setReturning] = useState(false)
  const [returnReason, setReturnReason] = useState("")
  const [flaggedSelection, setFlaggedSelection] = useState<string[]>([])

  // Reassign panel state
  const [members, setMembers] = useState<MemberRow[]>([])
  const [membersError, setMembersError] = useState<unknown>(null)
  const [targetMembershipId, setTargetMembershipId] = useState("")

  const hadRow = useRef(Boolean(row))
  const templateLoadedKey = useRef<string | null>(null)
  const baselineCaptured = useRef(false)

  const loadAux = useCallback(
    async (id: string) => {
      const [revRes, fndRes, histRes] = await Promise.all([
        client.listInspectionReviews(id),
        client.listInspectionFindings(id),
        client.listInspectionHistory(id),
      ])
      if (revRes.ok) {
        setReviews(Array.isArray(revRes.data) ? revRes.data : [])
        setReviewsErr(null)
      } else {
        setReviews([])
        setReviewsErr({ tone: "error", text: failText(revRes), make: failLater(revRes) })
      }
      if (fndRes.ok) {
        setFindings(Array.isArray(fndRes.data) ? fndRes.data : [])
        setFindingsErr(null)
      } else {
        setFindings([])
        setFindingsErr({ tone: "error", text: failText(fndRes), make: failLater(fndRes) })
      }
      if (histRes.ok) {
        setHistory(Array.isArray(histRes.data) ? histRes.data : [])
        setHistoryUnavailable(false)
        setHistoryErr(null)
      } else {
        setHistory([])
        const unavailable =
          histRes.status === 404 || histRes.status === 502 || histRes.code === "database_error"
        setHistoryUnavailable(unavailable)
        setHistoryErr(
          unavailable ? null : { tone: "error", text: failText(histRes), make: failLater(histRes) },
        )
      }
    },
    [client, failText],
  )

  const loadTemplate = useCallback(
    async (templateId: string, templateVersion: number) => {
      const key = `${templateId}:${templateVersion}`
      if (templateLoadedKey.current === key) return
      setTemplateMsg(null)
      const vRes = await client.getFormVersion(templateId, templateVersion)
      if (vRes.ok) {
        const parsed = extractTemplateFromServer(vRes.data)
        if (parsed) {
          templateLoadedKey.current = key
          setFormDef(parsed)
          return
        }
      }
      const fRes = await client.getForm(templateId)
      if (fRes.ok) {
        const parsed = extractTemplateFromServer(fRes.data)
        if (parsed) {
          templateLoadedKey.current = key
          setFormDef(parsed)
          return
        }
      }
      setTemplateMsg(
        !vRes.ok
          ? { tone: "error", text: failText(vRes), make: failLater(vRes) }
          : !fRes.ok
            ? { tone: "error", text: failText(fRes), make: failLater(fRes) }
            : {
                tone: "error",
                text: serverErrorText("form_version_not_found", langRef.current),
                make: (l) => serverErrorText("form_version_not_found", l),
              },
      )
    },
    [client, failText],
  )

  const loadAll = useCallback(
    async (opts?: { background?: boolean; syncAnswers?: boolean }) => {
      if (!opts?.background) setLoading(true)
      setLoadErr(null)
      const res = await client.getInspection(openId)
      if (!res.ok) {
        setLoading(false)
        if (!hadRow.current && (res.status === 404 || res.status === 403)) {
          setMissing(true)
        } else {
          setLoadErr({ tone: "error", text: failText(res), make: failLater(res) })
        }
        return undefined
      }
      const next = res.data
      setDetail(next)
      setMissing(false)
      if (opts?.syncAnswers !== false) {
        const map = answersArrayToMap(next.answers)
        setAnswers(map)
        setDirty(false)
        if (next.status !== "returned") {
          setReturnedBaseline(Array.isArray(next.answers) ? next.answers : [])
          baselineCaptured.current = false
        } else if (!baselineCaptured.current) {
          setReturnedBaseline(Array.isArray(next.answers) ? next.answers : [])
          baselineCaptured.current = true
        }
      }
      await Promise.all([loadTemplate(next.templateId, next.templateVersion), loadAux(openId)])
      setLoading(false)
      return next
    },
    [client, openId, failText, loadTemplate, loadAux],
  )

  useEffect(() => {
    void loadAll({ syncAnswers: true })
  }, [loadAll])

  const showReassign =
    !!detail &&
    (role === "superadmin" || role === "admin") &&
    (detail.status === "draft" || detail.status === "returned") &&
    !isSelfInspection(detail, userId, membershipId)

  useEffect(() => {
    if (!showReassign || !detail) return
    let active = true
    setMembersError(null)
    select<MemberRow[]>(
      "v_memberships",
      {
        workspaceId: `eq.${tenantId}`,
        status: "eq.active",
        select: "id,membershipId,role,status,displayName,email",
        order: "role.asc",
      },
      tokenRef.current,
    )
      .then((list) => {
        if (!active) return
        const filtered = (Array.isArray(list) ? list : []).filter(
          (m) => m.status === "active" && m.membershipId && m.membershipId !== detail.inspectorMembershipId,
        )
        setMembers(filtered)
      })
      .catch((e) => {
        if (!active) return
        setMembers([])
        setMembersError(e ?? new Error("request_failed"))
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showReassign, tenantId, detail?.inspectorMembershipId])

  const returnedCtx = useMemo(() => latestReturnedContext(reviews), [reviews])
  const latestReturnedReview = useMemo(() => {
    for (let i = reviews.length - 1; i >= 0; i--) {
      if (reviews[i]?.decision === "returned") return reviews[i]
    }
    return null
  }, [reviews])

  const questionTitleById = useMemo(() => {
    const map = new Map<string, Question>()
    if (formDef) {
      for (const q of formDef.questions) map.set(q.id, q)
    }
    return map
  }, [formDef])

  if (missing && !detail) {
    return (
      <div className="platform-stack">
        <PortalEmpty titleKey="inspections.notFound.title" hintKey="inspections.notFound.hint" />
        <div>
          <button type="button" className="button-outline" onClick={onBack}>
            {rtl ? <ArrowRight size={15} aria-hidden="true" /> : <ArrowLeft size={15} aria-hidden="true" />}
            {t("inspections.back")}
          </button>
        </div>
      </div>
    )
  }

  if (loading && !detail) {
    return <PortalLoading label={t("inspections.loading")} />
  }

  if (!detail) {
    return (
      <div className="platform-stack">
        <Note msg={loadErr ?? msg} />
        <div className="platform-actions">
          <button type="button" className="button-outline" onClick={() => void loadAll({ syncAnswers: true })}>
            {t("generic.retry")}
          </button>
          <button type="button" className="button-outline" onClick={onBack}>
            {t("inspections.back")}
          </button>
        </div>
      </div>
    )
  }

  const d: InspectionDetail = detail
  const editable = canEditInspection(d, userId, membershipId)
  const selfInspection = isSelfInspection(d, userId, membershipId)
  const reviewable = canReviewInspection(d, userId, membershipId)
  const awaitingReview = d.status === "submitted" || d.status === "in_review"
  const flaggedIds = d.status === "returned" && returnedCtx ? returnedCtx.flaggedQuestionIds : []

  const sKey = statusCopyKey(d.status)
  const stKey = stageCopyKey(d.currentStage)

  const setAnswer = (questionId: string, value: unknown) => {
    setAnswers((prev) => ({ ...prev, [questionId]: value }))
    setTouched((prev) => {
      if (prev.has(questionId)) return prev
      const next = new Set(prev)
      next.add(questionId)
      return next
    })
    setDirty(true)
  }

  async function verifyWrite(
    revisionBefore: number,
    expectedAfter: (r: {
      revision?: number
      status?: string
      currentStage?: string | null
      inspectorMembershipId?: string
    }) => boolean,
  ) {
    setMsg({
      tone: "warn",
      text: t("inspections.unknown.checking"),
      make: (_l, tt) => tt("inspections.unknown.checking"),
    })
    const verdict = await verifyInspectionAfterUnknown(
      (id) => client.getInspection(id),
      d.id,
      revisionBefore,
      expectedAfter,
    )
    if (verdict === "applied") {
      await loadAll({ background: true, syncAnswers: true })
      onChanged()
      setMsg({
        tone: "ok",
        text: t("inspections.unknown.applied"),
        make: (_l, tt) => tt("inspections.unknown.applied"),
      })
    } else if (verdict === "not_applied") {
      setMsg({
        tone: "error",
        text: t("inspections.unknown.notApplied"),
        make: (_l, tt) => tt("inspections.unknown.notApplied"),
      })
    } else {
      setMsg({
        tone: "warn",
        text: t("inspections.unknown.unsure"),
        make: (_l, tt) => tt("inspections.unknown.unsure"),
      })
    }
  }

  async function saveDraft() {
    if (!formDef) return
    setBusy(true)
    setMsg(null)
    const answersPayload = mapToAnswersArray(answers)
    const op = buildAnswersOp({
      tenantId,
      inspectionId: d.id,
      expectedRevision: d.revision,
      answers: answersPayload,
    })
    const r = await client.sync({ tenantId, ops: [op] })
    setBusy(false)
    if (!r.ok) {
      if (isOutcomeUnknown(r)) {
        await verifyWrite(d.revision, (x) => typeof x.revision === "number" && x.revision > d.revision)
        return
      }
      setMsg({ tone: "error", text: failText(r), make: failLater(r) })
      return
    }
    const inspected = inspectSyncResult(r.data)
    if (!inspected.ok) {
      setMsg({
        tone: "error",
        text: serverErrorText(inspected.reason, lang),
        make: (l) => serverErrorText(inspected.reason, l),
      })
      return
    }
    const nextRevision = typeof inspected.revision === "number" ? inspected.revision : d.revision + 1
    setDetail((prev) => (prev ? { ...prev, revision: nextRevision, answers: answersPayload } : prev))
    setDirty(false)
    onChanged()
    setMsg({
      tone: "ok",
      text: t("inspections.runner.saved"),
      make: (_l, tt) => tt("inspections.runner.saved"),
    })
  }

  async function submitInspection() {
    if (!formDef) return
    setAttempted(true)
    setMsg(null)

    const missingIds = missingRequiredQuestionIds(formDef, answers)
    if (missingIds.length > 0) {
      setMsg({
        tone: "error",
        text: t("inspections.runner.requiredMissing"),
        make: (_l, tt) => tt("inspections.runner.requiredMissing"),
      })
      document.getElementById(`question-${missingIds[0]}`)?.scrollIntoView({ block: "center" })
      return
    }

    const visibleIds = evaluateConditions(formDef, answers)
    const visibleAnswers = mapToAnswersArray(answers, visibleIds)

    if (d.status === "draft") {
      setBusy(true)
      const ops = buildSubmitOps({
        tenantId,
        inspectionId: d.id,
        expectedRevision: d.revision,
        answers: visibleAnswers,
      })
      const r = await client.sync({ tenantId, ops })
      setBusy(false)
      if (!r.ok) {
        if (isOutcomeUnknown(r)) {
          await verifyWrite(d.revision, (x) => x.status !== undefined && x.status !== "draft")
          return
        }
        setMsg({ tone: "error", text: failText(r), make: failLater(r) })
        return
      }
      const inspected = inspectSyncResult(r.data)
      if (!inspected.ok) {
        // If answers op applied before submit op rejected, refresh revision so retries stay aligned.
        const appliedEarlier = Array.isArray(r.data?.results)
          ? r.data.results.some((entry) => entry.status === "applied")
          : false
        if (appliedEarlier) {
          await loadAll({ background: true, syncAnswers: false })
          setDirty(false)
        }
        setMsg({
          tone: "error",
          text: serverErrorText(inspected.reason, lang),
          make: (l) => serverErrorText(inspected.reason, l),
        })
        return
      }
      setDirty(false)
      await loadAll({ background: true, syncAnswers: true })
      onChanged()
      setMsg({
        tone: "ok",
        text: t("inspections.runner.submitted"),
        make: (_l, tt) => tt("inspections.runner.submitted"),
      })
      return
    }

    if (d.status === "returned") {
      const priorServerDraftExists =
        latestReturnedReview !== null && d.revision > latestReturnedReview.revision && !dirty
      if (!priorServerDraftExists) {
        const changed = changedQuestions(
          { answers: returnedBaseline },
          { answers: visibleAnswers },
        )
        const check = resubmitCheck(flaggedIds, changed)
        if (check === "no_change") {
          setMsg({
            tone: "error",
            text: t("inspections.resubmit.noChange"),
            make: (_l, tt) => tt("inspections.resubmit.noChange"),
          })
          return
        }
        if (check === "only_unflagged") {
          setMsg({
            tone: "error",
            text: t("inspections.resubmit.onlyUnflagged"),
            make: (_l, tt) => tt("inspections.resubmit.onlyUnflagged"),
          })
          return
        }
      }

      setBusy(true)
      let expectedRevision = d.revision
      if (dirty) {
        const answersOp = buildAnswersOp({
          tenantId,
          inspectionId: d.id,
          expectedRevision: d.revision,
          answers: visibleAnswers,
        })
        const syncRes = await client.sync({ tenantId, ops: [answersOp] })
        if (!syncRes.ok) {
          setBusy(false)
          if (isOutcomeUnknown(syncRes)) {
            await verifyWrite(d.revision, (x) => typeof x.revision === "number" && x.revision > d.revision)
            return
          }
          setMsg({ tone: "error", text: failText(syncRes), make: failLater(syncRes) })
          return
        }
        const inspected = inspectSyncResult(syncRes.data)
        if (!inspected.ok) {
          setBusy(false)
          setMsg({
            tone: "error",
            text: serverErrorText(inspected.reason, lang),
            make: (l) => serverErrorText(inspected.reason, l),
          })
          return
        }
        expectedRevision = typeof inspected.revision === "number" ? inspected.revision : d.revision + 1
        setDetail((prev) => (prev ? { ...prev, revision: expectedRevision, answers: visibleAnswers } : prev))
        setDirty(false)
      }

      const cleanReply = clampReply(reply)
      const res = await client.resubmitInspection(d.id, {
        expectedRevision,
        ...(cleanReply.trim() ? { reply: cleanReply } : {}),
      })
      setBusy(false)
      if (!res.ok) {
        if (isOutcomeUnknown(res)) {
          await verifyWrite(expectedRevision, (x) => x.status !== undefined && x.status !== "returned")
          return
        }
        setMsg({ tone: "error", text: failText(res), make: failLater(res) })
        return
      }
      setReply("")
      await loadAll({ background: true, syncAnswers: true })
      onChanged()
      setMsg({
        tone: "ok",
        text: t("inspections.runner.resubmitted"),
        make: (_l, tt) => tt("inspections.runner.resubmitted"),
      })
    }
  }

  async function submitApprove() {
    setBusy(true)
    setMsg(null)
    setConfirmApprove(false)
    const r = await client.review(d.id, { expectedRevision: d.revision, decision: "approve" })
    setBusy(false)
    if (r.ok) {
      await loadAll({ background: true, syncAnswers: true })
      onChanged()
      setMsg({
        tone: "ok",
        text: t("inspections.review.doneApprove"),
        make: (_l, tt) => tt("inspections.review.doneApprove"),
      })
      return
    }
    if (isOutcomeUnknown(r)) {
      await verifyWrite(
        d.revision,
        (x) =>
          (typeof x.revision === "number" && x.revision > d.revision) ||
          (x.status !== undefined && x.status !== "submitted" && x.status !== "in_review") ||
          x.currentStage !== d.currentStage,
      )
      return
    }
    setMsg({ tone: "error", text: failText(r), make: failLater(r) })
  }

  async function submitReturn() {
    if (charCount(returnReason) < MIN_RETURN_REASON_LENGTH) {
      setMsg({
        tone: "error",
        text: serverErrorText("reason_too_short", lang),
        make: (l) => serverErrorText("reason_too_short", l),
      })
      return
    }
    setBusy(true)
    setMsg(null)
    const r = await client.review(d.id, {
      expectedRevision: d.revision,
      decision: "return",
      reason: returnReason.trim(),
      ...(flaggedSelection.length > 0 ? { flaggedQuestionIds: flaggedSelection } : {}),
    })
    setBusy(false)
    if (r.ok) {
      setReturning(false)
      setReturnReason("")
      setFlaggedSelection([])
      await loadAll({ background: true, syncAnswers: true })
      onChanged()
      setMsg({
        tone: "ok",
        text: t("inspections.review.doneReturn"),
        make: (_l, tt) => tt("inspections.review.doneReturn"),
      })
      return
    }
    if (isOutcomeUnknown(r)) {
      await verifyWrite(
        d.revision,
        (x) => (typeof x.revision === "number" && x.revision > d.revision) || x.status === "returned",
      )
      return
    }
    setMsg({ tone: "error", text: failText(r), make: failLater(r) })
  }

  async function submitReassign() {
    if (!targetMembershipId) return
    setBusy(true)
    setMsg(null)
    const chosen = targetMembershipId
    const r = await client.reassignInspection(d.id, {
      expectedRevision: d.revision,
      membershipId: chosen,
    })
    setBusy(false)
    if (r.ok) {
      setTargetMembershipId("")
      await loadAll({ background: true, syncAnswers: true })
      onChanged()
      setMsg({
        tone: "ok",
        text: t("inspections.reassign.done"),
        make: (_l, tt) => tt("inspections.reassign.done"),
      })
      return
    }
    if (isOutcomeUnknown(r)) {
      await verifyWrite(
        d.revision,
        (x) =>
          (typeof x.revision === "number" && x.revision > d.revision) ||
          x.inspectorMembershipId === chosen,
      )
      return
    }
    setMsg({ tone: "error", text: failText(r), make: failLater(r) })
  }

  const tabs: { key: DetailTab; label: string; count?: number }[] = [
    { key: "questions", label: t("inspections.tab.questions") },
    { key: "reviews", label: t("inspections.tab.reviews"), count: reviews.length },
    { key: "findings", label: t("inspections.tab.findings"), count: findings.length },
    { key: "history", label: t("inspections.tab.history") },
  ]

  const visibleIds = formDef ? evaluateConditions(formDef, answers) : new Set<string>()
  const runtimeStates = formDef ? getQuestionRuntimeStates(formDef, answers) : {}
  const sections = formDef ? orderedSectionsAndQuestions(formDef) : []
  const flaggableQuestions = formDef
    ? sections.flatMap((s) => s.questions.filter((q) => q.type !== "instruction"))
    : []

  const renderRunnerInput = (question: Question, isRequired: boolean) => {
    const inputId = `input-${question.id}`
    const value = answers[question.id]
    const labelText = pickLocalizedText(question.title, lang, question.id)

    switch (question.type) {
      case "short_text":
        return (
          <input
            id={inputId}
            type="text"
            aria-label={labelText}
            aria-required={isRequired}
            value={typeof value === "string" ? value : value == null ? "" : String(value)}
            placeholder={typeof question.config.placeholder === "string" ? question.config.placeholder : undefined}
            maxLength={typeof question.config.maxLength === "number" ? question.config.maxLength : undefined}
            disabled={busy}
            onChange={(e) => setAnswer(question.id, e.target.value)}
          />
        )
      case "long_text":
        return (
          <textarea
            id={inputId}
            rows={4}
            aria-label={labelText}
            aria-required={isRequired}
            value={typeof value === "string" ? value : value == null ? "" : String(value)}
            placeholder={typeof question.config.placeholder === "string" ? question.config.placeholder : undefined}
            maxLength={typeof question.config.maxLength === "number" ? question.config.maxLength : undefined}
            disabled={busy}
            onChange={(e) => setAnswer(question.id, e.target.value)}
          />
        )
      case "integer":
        return (
          <input
            id={inputId}
            type="text"
            inputMode="numeric"
            dir="ltr"
            aria-label={labelText}
            aria-required={isRequired}
            value={value == null ? "" : String(value)}
            disabled={busy}
            onChange={(e) => {
              const norm = normalizeNumberInput(e.target.value).trim()
              if (norm === "") setAnswer(question.id, "")
              else if (/^-?\d+$/.test(norm)) setAnswer(question.id, Number(norm))
              else setAnswer(question.id, norm)
            }}
          />
        )
      case "decimal":
        return (
          <input
            id={inputId}
            type="text"
            inputMode="decimal"
            dir="ltr"
            aria-label={labelText}
            aria-required={isRequired}
            value={value == null ? "" : String(value)}
            disabled={busy}
            onChange={(e) => {
              const norm = normalizeNumberInput(e.target.value).trim()
              if (norm === "") setAnswer(question.id, "")
              else if (/^-?\d+(?:\.\d*[1-9])?$/.test(norm)) setAnswer(question.id, Number(norm))
              else setAnswer(question.id, norm)
            }}
            onBlur={() => {
              if (typeof value === "string" && /^-?\d+(?:\.\d+)?$/.test(value)) {
                setAnswer(question.id, Number(value))
              }
            }}
          />
        )
      case "boolean": {
        const yesLabel = pickLocalizedText(
          question.config.yesLabel as { en?: string; ar?: string } | undefined,
          lang,
          t("inspections.yes"),
        )
        const noLabel = pickLocalizedText(
          question.config.noLabel as { en?: string; ar?: string } | undefined,
          lang,
          t("inspections.no"),
        )
        return (
          <div className="runner-choice-row" role="group" aria-label={labelText}>
            {[
              { option: true, text: yesLabel },
              { option: false, text: noLabel },
            ].map(({ option, text }) => (
              <button
                key={String(option)}
                type="button"
                className={value === option ? "selected" : ""}
                aria-pressed={value === option}
                disabled={busy}
                onClick={() => setAnswer(question.id, option)}
              >
                {value === option ? <Check size={16} aria-hidden="true" /> : null}
                {text}
              </button>
            ))}
          </div>
        )
      }
      case "single_select":
      case "multi_select": {
        const choices = question.config.choices ?? []
        const isMulti = question.type === "multi_select"
        return (
          <div className="runner-options" role={isMulti ? "group" : "radiogroup"} aria-label={labelText}>
            {choices.map((choice) => {
              const selected = isMulti ? Array.isArray(value) && value.includes(choice.id) : value === choice.id
              return (
                <label className={`runner-option${selected ? " selected" : ""}`} key={choice.id}>
                  <input
                    type={isMulti ? "checkbox" : "radio"}
                    name={question.id}
                    checked={selected}
                    disabled={busy}
                    onChange={() => {
                      if (isMulti) {
                        const prevArr = Array.isArray(value) ? (value as string[]) : []
                        setAnswer(
                          question.id,
                          selected ? prevArr.filter((id) => id !== choice.id) : [...prevArr, choice.id],
                        )
                      } else {
                        setAnswer(question.id, choice.id)
                      }
                    }}
                  />
                  <span>
                    <bdi>{pickLocalizedText(choice.label, lang, choice.id)}</bdi>
                  </span>
                </label>
              )
            })}
          </div>
        )
      }
      case "date":
        return (
          <IsoDateInput
            id={inputId}
            ariaLabel={labelText}
            ariaRequired={isRequired}
            language={lang}
            value={typeof value === "string" ? value : ""}
            disabled={busy}
            onCommit={(v) => setAnswer(question.id, v)}
          />
        )
      case "time":
        return (
          <input
            id={inputId}
            type="time"
            dir="ltr"
            aria-label={labelText}
            aria-required={isRequired}
            value={typeof value === "string" ? value : ""}
            disabled={busy}
            onChange={(e) => setAnswer(question.id, e.target.value)}
          />
        )
      case "datetime":
        return (
          <input
            id={inputId}
            type="datetime-local"
            dir="ltr"
            aria-label={labelText}
            aria-required={isRequired}
            value={toDateTimeInputValue(value)}
            disabled={busy}
            onChange={(e) => setAnswer(question.id, e.target.value)}
          />
        )
      case "gps":
        return (
          <input
            id={inputId}
            type="text"
            dir="ltr"
            inputMode="decimal"
            placeholder="30.0444, 31.2357"
            aria-label={labelText}
            aria-required={isRequired}
            value={typeof value === "string" ? value : ""}
            disabled={busy}
            onChange={(e) => setAnswer(question.id, normalizeNumberInput(e.target.value))}
          />
        )
      case "location":
        return (
          <input
            id={inputId}
            type="text"
            aria-label={labelText}
            aria-required={isRequired}
            placeholder={typeof question.config.placeholder === "string" ? question.config.placeholder : undefined}
            value={typeof value === "string" ? value : ""}
            disabled={busy}
            onChange={(e) => setAnswer(question.id, e.target.value)}
          />
        )
      case "barcode_qr":
        return (
          <input
            id={inputId}
            type="text"
            dir="ltr"
            aria-label={labelText}
            aria-required={isRequired}
            maxLength={typeof question.config.maxLength === "number" ? question.config.maxLength : 128}
            value={typeof value === "string" ? value : ""}
            disabled={busy}
            onChange={(e) => setAnswer(question.id, e.target.value)}
          />
        )
      case "calculated": {
        const computed = formDef ? computeCalculatedAnswer(question, answers, formDef.questions) : null
        return (
          <div className="runner-calculated">
            <output id={inputId} aria-label={labelText}>
              <strong>{computed !== null ? localDigits(computed, lang) : t("inspections.na")}</strong>
            </output>
          </div>
        )
      }
      case "attestation": {
        const statement = pickLocalizedText(
          question.config.statement as { en?: string; ar?: string } | undefined,
          lang,
          labelText,
        )
        return (
          <label className={`runner-option${value === true ? " selected" : ""}`}>
            <input
              id={inputId}
              type="checkbox"
              checked={value === true}
              disabled={busy}
              onChange={(e) => setAnswer(question.id, e.target.checked)}
            />
            <span>
              <bdi>{statement}</bdi>
            </span>
          </label>
        )
      }
      case "signature":
        return (
          <div className="runner-signature">
            <input
              id={inputId}
              type="text"
              aria-label={labelText}
              aria-required={isRequired}
              value={typeof value === "string" ? value : ""}
              disabled={busy}
              onChange={(e) => setAnswer(question.id, e.target.value)}
            />
            {typeof value === "string" && value.trim() ? (
              <div className="runner-signature-bar">
                <strong dir="auto">
                  <bdi>{value}</bdi>
                </strong>
              </div>
            ) : null}
            {typeof question.config.notice === "string" && question.config.notice ? (
              <small className="platform-muted">{question.config.notice}</small>
            ) : null}
          </div>
        )
      case "photo":
      case "file":
        return (
          <div className="runner-unsupported">
            <p className="platform-muted" role="note">
              {t("inspections.evidence.pendingNote")}
            </p>
            {Array.isArray(value) && value.length > 0 ? (
              <p className="platform-muted" dir="auto">
                {value.map((v) => String(v)).join(", ")}
              </p>
            ) : null}
          </div>
        )
      default:
        return (
          <input
            id={inputId}
            type="text"
            aria-label={labelText}
            aria-required={isRequired}
            value={value == null ? "" : String(value)}
            disabled={busy}
            onChange={(e) => setAnswer(question.id, e.target.value)}
          />
        )
    }
  }

  let runningNumber = 0

  return (
    <div className="platform-stack">
      <div className="panel platform-panel">
        <div className="panel-header">
          <div>
            <h2>
              <bdi>{d.title || "—"}</bdi>
            </h2>
            <div className="platform-actions" style={{ marginTop: 6, alignItems: "center" }}>
              <StatusBadge status={d.status} label={sKey ? t(sKey) : d.status} />
              {d.currentStage ? (
                <span className="ux-badge ux-badge-in-review">
                  {stKey ? t(stKey) : d.currentStage}
                </span>
              ) : null}
              <span className="platform-muted">
                {t("inspections.col.revision")} {localDigits(String(d.revision), lang)} ·{" "}
                {t("inspections.detail.version", {
                  version: localDigits(String(d.templateVersion), lang),
                })}
              </span>
            </div>
          </div>
          <button type="button" className="button-outline" onClick={onBack}>
            {rtl ? <ArrowRight size={15} aria-hidden="true" /> : <ArrowLeft size={15} aria-hidden="true" />}
            {t("inspections.back")}
          </button>
        </div>

        <div style={{ paddingInline: 16 }}>
          <Note msg={msg} />
          <div className="inspection-meta-grid">
            <div className="inspection-meta">
              <span>{t("inspections.col.site")}</span>
              <strong>
                <bdi>{siteLabel(siteNames, d.siteId)}</bdi>
              </strong>
            </div>
            <div className="inspection-meta">
              <span>{t("inspections.detail.inspector")}</span>
              <strong>
                <bdi>{memberLabel(memberNames, d.inspectorMembershipId || d.inspectorId)}</bdi>
              </strong>
            </div>
            <div className="inspection-meta">
              <span>{t("inspections.detail.createdAt")}</span>
              <strong>{d.createdAt ? new Date(d.createdAt).toLocaleString(dateLocale(lang)) : "—"}</strong>
            </div>
            <div className="inspection-meta">
              <span>{t("inspections.detail.submittedAt")}</span>
              <strong>{d.submittedAt ? new Date(d.submittedAt).toLocaleString(dateLocale(lang)) : "—"}</strong>
            </div>
          </div>
        </div>

        <div className="inspection-tabs" role="tablist" aria-label={t("inspections.title")}>
          {tabs.map((item) => (
            <button
              key={item.key}
              type="button"
              id={`tab-${item.key}`}
              role="tab"
              aria-selected={tab === item.key}
              aria-controls="inspection-tabpanel"
              tabIndex={tab === item.key ? 0 : -1}
              onClick={() => setTab(item.key)}
              onKeyDown={(e) => {
                const order = tabs.map((entry) => entry.key)
                const at = order.indexOf(tab)
                const step = e.key === "ArrowRight" ? (rtl ? -1 : 1) : e.key === "ArrowLeft" ? (rtl ? 1 : -1) : 0
                if (step) {
                  e.preventDefault()
                  const nextTab = order[(at + step + order.length) % order.length]
                  setTab(nextTab)
                  document.getElementById(`tab-${nextTab}`)?.focus()
                }
              }}
            >
              {item.label}
              {typeof item.count === "number" && item.count > 0 ? (
                <span className="ux-count">{localDigits(String(item.count), lang)}</span>
              ) : null}
            </button>
          ))}
        </div>

        <div className="inspection-panel" id="inspection-tabpanel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
          {tab === "questions" ? (
            <>
              <Note msg={templateMsg} />
              {templateMsg ? (
                <div className="platform-actions" style={{ marginBottom: 12 }}>
                  <button
                    type="button"
                    className="button-outline"
                    onClick={() => {
                      templateLoadedKey.current = null
                      void loadTemplate(d.templateId, d.templateVersion)
                    }}
                  >
                    {t("generic.retry")}
                  </button>
                </div>
              ) : null}

              {formDef ? (
                editable ? (
                  <div className="inspection-runner">
                    {d.status === "returned" && reviewsErr ? (
                      <div className="runner-returned">
                        <Note msg={reviewsErr} />
                      </div>
                    ) : null}
                    {d.status === "returned" && returnedCtx ? (
                      <div className="runner-returned" role="status">
                        <p>
                          <strong>
                            {stageCopyKey(returnedCtx.stage)
                              ? t(stageCopyKey(returnedCtx.stage)!)
                              : returnedCtx.stage}
                          </strong>
                          {returnedCtx.reason ? (
                            <>
                              {" · "}
                              <bdi>{returnedCtx.reason}</bdi>
                            </>
                          ) : null}
                        </p>
                        {flaggedIds.length > 0 ? (
                          <p className="platform-muted">
                            {t("inspections.review.flaggedBadge")}: {localDigits(String(flaggedIds.length), lang)}
                          </p>
                        ) : null}
                        <label>
                          {t("inspections.runner.reply")}
                          <textarea
                            value={reply}
                            onChange={(e) => setReply(clampReply(e.target.value))}
                            placeholder={t("inspections.reply.placeholder")}
                            maxLength={MAX_REPLY_LENGTH}
                            rows={3}
                            disabled={busy}
                          />
                        </label>
                      </div>
                    ) : null}

                    {sections.map(({ section, questions }, sIdx) => {
                      const visibleQs = questions.filter((q) => visibleIds.has(q.id))
                      if (visibleQs.length === 0) return null
                      const secTitle = pickLocalizedText(section.title, lang, "")
                      const secDesc = pickLocalizedText(section.description, lang, "")
                      return (
                        <div key={section.id}>
                          <div className="runner-section-heading">
                            <span>
                              {localDigits(String(sIdx + 1), lang)} / {localDigits(String(sections.length), lang)}
                            </span>
                            {secTitle ? (
                              <h3>
                                <bdi>{secTitle}</bdi>
                              </h3>
                            ) : null}
                            {secDesc ? (
                              <p>
                                <bdi>{secDesc}</bdi>
                              </p>
                            ) : null}
                          </div>
                          <div className="runner-questions">
                            {visibleQs.map((question) => {
                              if (question.type === "instruction") {
                                const content = pickLocalizedText(
                                  question.config.content as { en?: string; ar?: string } | undefined,
                                  lang,
                                  pickLocalizedText(question.title, lang, ""),
                                )
                                return (
                                  <article className="runner-question" id={`question-${question.id}`} key={question.id}>
                                    <div className="runner-instruction" dir="auto">
                                      <bdi>{content}</bdi>
                                    </div>
                                  </article>
                                )
                              }
                              runningNumber += 1
                              const isFlagged = flaggedIds.includes(question.id)
                              const isRequired = runtimeStates[question.id]?.required ?? question.required
                              const effectiveQ: Question = { ...question, required: isRequired }
                              const valForErr =
                                question.type === "calculated"
                                  ? (answers[question.id] ??
                                      computeCalculatedAnswer(question, answers, formDef.questions))
                                  : answers[question.id]
                              const errMsg = formatAnswerError(effectiveQ, valForErr, lang)
                              const showErr = Boolean(errMsg && (touched.has(question.id) || attempted))
                              const helpText = pickLocalizedText(question.help, lang, "")
                              return (
                                <article
                                  key={question.id}
                                  id={`question-${question.id}`}
                                  className={`runner-question${isFlagged ? " is-flagged" : ""}${showErr ? " has-error" : ""}`}
                                >
                                  {isFlagged ? (
                                    <p className="runner-flagged-chip">
                                      <Flag size={13} aria-hidden="true" style={{ display: "inline", marginInlineEnd: 4 }} />
                                      {t("inspections.review.flaggedBadge")}
                                    </p>
                                  ) : null}
                                  <div className="runner-question-title">
                                    <span className="ux-qnum">
                                      {localDigits(String(runningNumber).padStart(2, "0"), lang)}
                                    </span>
                                    {GROUPED_OR_PLACEHOLDER_TYPES.has(question.type) ? (
                                      <span className="runner-q-label">
                                        <bdi>{pickLocalizedText(question.title, lang, question.id)}</bdi>
                                        {isRequired ? <b aria-hidden="true"> *</b> : null}
                                      </span>
                                    ) : (
                                      <label htmlFor={`input-${question.id}`}>
                                        <bdi>{pickLocalizedText(question.title, lang, question.id)}</bdi>
                                        {isRequired ? <b aria-hidden="true"> *</b> : null}
                                      </label>
                                    )}
                                  </div>
                                  {helpText ? (
                                    <p className="ux-help">
                                      <bdi>{helpText}</bdi>
                                    </p>
                                  ) : null}
                                  {renderRunnerInput(question, isRequired)}
                                  {showErr ? (
                                    <small className="runner-error" role="alert">
                                      {errMsg}
                                    </small>
                                  ) : null}
                                </article>
                              )
                            })}
                          </div>
                        </div>
                      )
                    })}

                    <footer className="runner-footer">
                      <span className={`ux-save-state${dirty ? " ux-save-dirty" : ""}`} role="status">
                        {busy ? t("inspections.working") : dirty ? "•" : ""}
                      </span>
                      <div className="ux-footer-buttons">
                        <button type="button" className="button-outline" disabled={busy} onClick={saveDraft}>
                          {t("inspections.runner.saveDraft")}
                        </button>
                        <button type="button" className="button-primary" disabled={busy} onClick={submitInspection}>
                          {d.status === "returned"
                            ? t("inspections.runner.resubmit")
                            : t("inspections.runner.submit")}
                          {rtl ? (
                            <ChevronLeft size={16} aria-hidden="true" />
                          ) : (
                            <ChevronRight size={16} aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </footer>
                  </div>
                ) : (
                  <div>
                    <p className="platform-muted" role="note">
                      {t("inspections.runner.readonly")}
                    </p>
                    {sections.map(({ section, questions }) => {
                      const visibleQs = questions.filter((q) => visibleIds.has(q.id) && q.type !== "instruction")
                      if (visibleQs.length === 0) return null
                      return (
                        <section key={section.id} className="ux-review-section">
                          <h3>
                            <bdi>{pickLocalizedText(section.title, lang, "")}</bdi>
                          </h3>
                          {visibleQs.map((q) => {
                            const val =
                              q.type === "calculated"
                                ? (answers[q.id] ?? computeCalculatedAnswer(q, answers, formDef.questions))
                                : answers[q.id]
                            return (
                              <div className="inspection-answer-row" key={q.id}>
                                <strong>
                                  <bdi>{pickLocalizedText(q.title, lang, q.id)}</bdi>
                                </strong>
                                <span>
                                  <bdi>
                                    {formatAnswerDisplay(q, val, lang, {
                                      yes: t("inspections.yes"),
                                      no: t("inspections.no"),
                                      na: t("inspections.na"),
                                      unknownChoice: t("inspections.unknownChoice"),
                                    })}
                                  </bdi>
                                </span>
                              </div>
                            )
                          })}
                        </section>
                      )
                    })}
                  </div>
                )
              ) : null}

              {awaitingReview ? (
                <div className="inspection-review-actions">
                  {selfInspection ? (
                    <p className="platform-muted" role="note">
                      {t("inspections.review.selfBlocked")}
                    </p>
                  ) : reviewable ? (
                    <>
                      <div className="ux-review-buttons">
                        {!confirmApprove && !returning ? (
                          <>
                            <button
                              type="button"
                              className="button-primary"
                              disabled={busy}
                              onClick={() => {
                                setConfirmApprove(true)
                                setReturning(false)
                                setMsg(null)
                              }}
                            >
                              <Check size={15} aria-hidden="true" />
                              {t("inspections.review.approve")}
                            </button>
                            <button
                              type="button"
                              className="button-outline"
                              disabled={busy}
                              onClick={() => {
                                setReturning(true)
                                setConfirmApprove(false)
                                setMsg(null)
                              }}
                            >
                              {t("inspections.review.return")}
                            </button>
                          </>
                        ) : null}

                        {confirmApprove ? (
                          <>
                            <button
                              type="button"
                              className="button-primary"
                              disabled={busy}
                              onClick={submitApprove}
                            >
                              {busy ? t("inspections.working") : t("inspections.review.approveConfirm")}
                            </button>
                            <button
                              type="button"
                              className="button-outline"
                              disabled={busy}
                              onClick={() => setConfirmApprove(false)}
                            >
                              {t("inspections.cancel")}
                            </button>
                          </>
                        ) : null}
                      </div>

                      {returning ? (
                        <div className="platform-stack" style={{ marginTop: 8 }}>
                          <label>
                            {t("inspections.review.reason")}
                            <textarea
                              value={returnReason}
                              onChange={(e) => setReturnReason(e.target.value)}
                              placeholder={t("inspections.review.reasonPlaceholder")}
                              rows={3}
                              disabled={busy}
                            />
                          </label>
                          {flaggableQuestions.length > 0 ? (
                            <fieldset className="ux-flag-pick">
                              <legend>{t("inspections.review.flagQuestions")}</legend>
                              {flaggableQuestions.map((q, idx) => (
                                <label className="ux-flag-row" key={q.id}>
                                  <input
                                    type="checkbox"
                                    checked={flaggedSelection.includes(q.id)}
                                    disabled={busy}
                                    onChange={(e) => {
                                      setFlaggedSelection((prev) =>
                                        e.target.checked
                                          ? [...prev, q.id]
                                          : prev.filter((id) => id !== q.id),
                                      )
                                    }}
                                  />
                                  <span className="ux-flag-num">
                                    {localDigits(String(idx + 1).padStart(2, "0"), lang)}
                                  </span>
                                  <span className="ux-flag-text">
                                    <bdi>{pickLocalizedText(q.title, lang, q.id)}</bdi>
                                  </span>
                                </label>
                              ))}
                            </fieldset>
                          ) : null}
                          <div className="platform-actions">
                            <button
                              type="button"
                              className="button-primary"
                              disabled={busy || charCount(returnReason) < MIN_RETURN_REASON_LENGTH}
                              onClick={submitReturn}
                            >
                              {busy ? t("inspections.working") : t("inspections.review.returnConfirm")}
                            </button>
                            <button
                              type="button"
                              className="button-outline"
                              disabled={busy}
                              onClick={() => {
                                setReturning(false)
                                setReturnReason("")
                                setFlaggedSelection([])
                              }}
                            >
                              {t("inspections.cancel")}
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </>
                  ) : null}
                </div>
              ) : null}

              {showReassign ? (
                <div className="inspection-review-actions">
                  {membersError ? (
                    <p className="inspection-alert" role="alert" dir="auto">
                      {friendlyErrorLang(lang, membersError)}
                    </p>
                  ) : null}
                  <label>
                    {t("inspections.reassign.label")}
                    <select
                      value={targetMembershipId}
                      onChange={(e) => setTargetMembershipId(e.target.value)}
                      disabled={busy || Boolean(membersError)}
                    >
                      <option value="">{t("inspections.reassign.choose")}</option>
                      {members.map((m) => (
                        <option key={m.membershipId} value={m.membershipId}>
                          {`\u2068${m.displayName || m.email || m.membershipId}\u2069`}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="platform-actions">
                    <button
                      type="button"
                      className="button-outline"
                      disabled={busy || !targetMembershipId || Boolean(membersError)}
                      onClick={submitReassign}
                    >
                      {busy ? t("inspections.working") : t("inspections.reassign.submit")}
                    </button>
                  </div>
                </div>
              ) : null}
            </>
          ) : null}

          {tab === "reviews" ? (
            reviewsErr ? (
              <Note msg={reviewsErr} />
            ) : reviews.length === 0 ? (
              <p className="platform-muted">{t("inspections.reviews.empty")}</p>
            ) : (
              <ol className="inspection-history">
                {reviews.map((rev) => {
                  const revStageKey = stageCopyKey(rev.stage)
                  const revDecisionKey = statusCopyKey(rev.decision)
                  const flaggedTitles = (rev.flaggedQuestionIds ?? []).map((qid) => {
                    const q = questionTitleById.get(qid)
                    return q ? pickLocalizedText(q.title, lang, qid) : qid
                  })
                  return (
                    <li key={rev.id}>
                      <div>
                        <strong>{revStageKey ? t(revStageKey) : rev.stage}</strong>{" "}
                        <StatusBadge
                          status={rev.decision}
                          label={revDecisionKey ? t(revDecisionKey) : rev.decision}
                        />
                        {rev.reason ? (
                          <span>
                            <bdi>{rev.reason}</bdi>
                          </span>
                        ) : null}
                        {flaggedTitles.length > 0 ? (
                          <span>
                            {t("inspections.review.flaggedBadge")}:{" "}
                            <bdi>{flaggedTitles.join(", ")}</bdi>
                          </span>
                        ) : null}
                      </div>
                      <time dateTime={rev.at}>
                        {rev.at ? new Date(rev.at).toLocaleString(dateLocale(lang)) : "—"}
                      </time>
                    </li>
                  )
                })}
              </ol>
            )
          ) : null}

          {tab === "findings" ? (
            <>
              <p className="platform-muted" role="note">
                {t("inspections.findings.pendingNote")}
              </p>
              {findingsErr ? (
                <Note msg={findingsErr} />
              ) : findings.length === 0 ? (
                <p className="platform-muted">{t("inspections.findings.empty")}</p>
              ) : (
                findings.map((f) => (
                  <article className="inspection-finding ux-finding" key={f.id}>
                    <div className="ux-finding-head">
                      <div>
                        <strong>
                          <bdi>{f.title}</bdi>
                        </strong>
                        {f.description ? (
                          <span>
                            <bdi>{f.description}</bdi>
                          </span>
                        ) : null}
                      </div>
                      <div className="platform-actions">
                        <PriorityBadge priority={f.priority} label={priorityText(f.priority, lang)} />
                        <StatusBadge
                          status={findingBadgeTone(f.status)}
                          label={findingStatusText(f.status, lang)}
                        />
                      </div>
                    </div>
                    <div className="ux-finding-actions">
                      <span className="ux-muted">
                        {f.createdAt ? new Date(f.createdAt).toLocaleString(dateLocale(lang)) : "—"}
                      </span>
                    </div>
                  </article>
                ))
              )}
            </>
          ) : null}

          {tab === "history" ? (
            historyUnavailable ? (
              <p className="platform-muted" role="status">
                {t("inspections.history.unavailable")}
              </p>
            ) : historyErr ? (
              <Note msg={historyErr} />
            ) : history.length === 0 ? (
              <p className="platform-muted">{t("inspections.history.empty")}</p>
            ) : (
              <ol className="inspection-history">
                {history.map((ev) => {
                  const prevKey = stageCopyKey(ev.previousStage)
                  const nextKey = stageCopyKey(ev.nextStage)
                  const prevLabel = prevKey ? t(prevKey) : ev.previousStage
                  const nextLabel = nextKey ? t(nextKey) : ev.nextStage
                  const stageTransition =
                    prevLabel && nextLabel
                      ? `${prevLabel} → ${nextLabel}`
                      : nextLabel || prevLabel || ""
                  return (
                    <li key={ev.id}>
                      <div>
                        <strong>{historyEventText(ev.event, lang)}</strong>
                        {stageTransition ? <span>{stageTransition}</span> : null}
                        <span>
                          {t("inspections.col.revision")} {localDigits(String(ev.revision), lang)}
                          {ev.actorUserId ? (
                            <>
                              {" · "}
                              <bdi dir="ltr">{ev.actorUserId}</bdi>
                            </>
                          ) : null}
                        </span>
                        {ev.reason ? (
                          <span>
                            <bdi>{ev.reason}</bdi>
                          </span>
                        ) : null}
                      </div>
                      <time dateTime={ev.createdAt}>
                        {ev.createdAt ? new Date(ev.createdAt).toLocaleString(dateLocale(lang)) : "—"}
                      </time>
                    </li>
                  )
                })}
              </ol>
            )
          ) : null}
        </div>
      </div>
    </div>
  )
}
