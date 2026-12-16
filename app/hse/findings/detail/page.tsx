"use client"

import Link from "next/link"
import { Suspense } from "react"
import { useSearchParams } from "next/navigation"
import { useEffect, useMemo, useState } from "react"
import { AlertOctagon, ArrowLeft, Paperclip } from "lucide-react"

import { SeverityBadge, StatusBadge } from "@/components/sentriq/journey/Badges"
import { Bdi, Code } from "@/components/sentriq/journey/Bdi"
import { JourneyShell, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { EmptyState, ErrorState, LoadingState } from "@/components/sentriq/states"
import {
  createAction,
  getFinding,
  JourneyApiError,
  listPeople,
  type FindingSummary,
  type Person,
} from "@/lib/sentriq/journey/api"
import { useJourneyT } from "@/lib/sentriq/journey/i18n"
import { SEVERITY_ORDER } from "@/lib/sentriq/journey/severity"

/**
 * S19 — Finding case file (anchor screen 4a).
 *
 * A forensic record: the observation, the inspection → section → question →
 * answer chain that produced it, the evidence, the audit trail, and the
 * ownership and SLA panel. Creating a corrective action lives here, and the
 * dialog refuses an assignee who is also the closure reviewer before the server
 * has to.
 */
/**
 * The record id travels in the query string, not the path: this app is a static
 * export to Cloudflare Pages, and an unbounded dynamic segment cannot be
 * rendered at build time. See docs/spec/DECISIONS.md (D11).
 */
export default function FindingDetailPage() {
  return (
    <Suspense fallback={null}>
      <JourneyShell title="Finding case file">
        {(ctx) => <FindingScreen ctx={ctx} />}
      </JourneyShell>
    </Suspense>
  )
}

interface FindingDetail extends FindingSummary {
  descriptionEn?: string | null
  descriptionAr?: string | null
  sourceSectionEn?: string | null
  sourceQuestionCode?: string | null
  sourceQuestionEn?: string | null
  sourceAnswer?: string | null
  formRevision?: number | null
  evidence?: Array<{ id: string; fileName?: string | null; url?: string | null }>
  timeline?: Array<{ id: string; at: string; actorName?: string | null; actorRole?: string | null; actionEn?: string | null; note?: string | null }>
}

function FindingScreen({ ctx }: { ctx: JourneyContext }) {
  const t = useJourneyT()
  const search = useSearchParams()
  const findingId = search?.get("findingId") ?? ""
  const [finding, setFinding] = useState<FindingDetail | null>(null)
  const [people, setPeople] = useState<Person[]>([])
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)

  useEffect(() => {
    if (!ctx.tenant || !findingId) return
    let active = true
    setLoading(true)
    setNotFound(false)
    setError(null)
    getFinding(findingId, { accessToken: ctx.accessToken, tenantId: ctx.tenant.id })
      .then((result) => {
        if (active) setFinding(result as FindingDetail)
      })
      .catch((cause) => {
        if (!active) return
        if (cause instanceof JourneyApiError && cause.status === 404) setNotFound(true)
        else setError(cause instanceof JourneyApiError ? cause.message : "finding_unavailable")
      })
      .finally(() => active && setLoading(false))
    listPeople({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id, query: { limit: 100 } })
      .then((page) => active && setPeople(page.items ?? []))
      .catch(() => active && setPeople([]))
    return () => {
      active = false
    }
  }, [ctx.accessToken, ctx.tenant, findingId, ctx.reload])

  const canCreateAction = ctx.allows("createCorrectiveAction")

  if (loading) return <LoadingState label={t("Loading")} />
  if (notFound) {
    return (
      <EmptyState
        title={t("Finding not found in active tenant.")}
        hint={t("The record either does not exist or belongs to another company.")}
        action={
          <Link className="sq-btn-secondary" href="/hse/findings">
            {t("Findings register")}
          </Link>
        }
      />
    )
  }
  if (error || !finding) {
    return <ErrorState title={t("The finding case file could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} />
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/hse/findings" className="mb-1 inline-flex items-center gap-1 text-xs font-semibold text-[var(--sq-blue-700)] hover:underline">
            <ArrowLeft className="sq-rtl-mirror h-3.5 w-3.5" aria-hidden="true" />
            {t("Findings register")}
          </Link>
          <h2 className="text-lg font-semibold text-[var(--sq-ink-950)]">{finding.titleEn}</h2>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--sq-ink-600)]">
            <Code>{finding.code}</Code>
            <SeverityBadge severity={finding.severity} />
            <StatusBadge status={finding.status} />
            <span>
              {t("Raised on")} <Bdi>{finding.raisedDate}</Bdi>
            </span>
          </p>
        </div>
        {canCreateAction ? (
          <button type="button" className="sq-btn-primary" onClick={() => setDialogOpen(true)}>
            {t("Create Corrective Action")}
          </button>
        ) : (
          <span className="text-xs text-[var(--sq-ink-600)]">{t("Your access envelope does not allow creating corrective actions.")}</span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          <section className="sq-panel p-4">
            <h3 className="text-sm font-semibold text-[var(--sq-ink-950)]">{t("Recorded non-conformance observation")}</h3>
            <p className="mt-1.5 text-sm text-[var(--sq-ink-800)]">{finding.descriptionEn ?? "—"}</p>
          </section>

          <section className="sq-panel p-4">
            <h3 className="text-sm font-semibold text-[var(--sq-ink-950)]">{t("Source inspection & question traceability")}</h3>
            <dl className="mt-2 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-[var(--sq-ink-600)]">{t("Source Inspection")}</dt>
                <dd className="mt-0.5">
                  {finding.sourceInspectionCode ? (
                    <Link href={`/hse/inspections/${finding.sourceInspectionId}`} className="font-semibold text-[var(--sq-blue-700)] hover:underline">
                      <Code>{finding.sourceInspectionCode}</Code>
                    </Link>
                  ) : (
                    "—"
                  )}
                  {finding.formRevision ? <span className="ms-2 text-[var(--sq-ink-600)]">Rev {finding.formRevision}</span> : null}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--sq-ink-600)]">{t("Section:")}</dt>
                <dd className="mt-0.5">{finding.sourceSectionEn ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-[var(--sq-ink-600)]">{t("Where it was found")}</dt>
                <dd className="mt-0.5">{finding.siteName ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-[var(--sq-ink-600)]">{t("Recorded triggering answer:")}</dt>
                <dd className="mt-0.5 font-semibold">{finding.sourceAnswer ?? "—"}</dd>
              </div>
            </dl>
            {finding.sourceQuestionEn ? (
              <p className="mt-2 rounded-[5px] border border-[var(--sq-border)] bg-[var(--sq-surface-subtle)] p-2 text-xs">
                <Code>{finding.sourceQuestionCode ?? ""}</Code> <span className="ms-1">{finding.sourceQuestionEn}</span>
              </p>
            ) : null}
          </section>

          <section className="sq-panel p-4">
            <h3 className="text-sm font-semibold text-[var(--sq-ink-950)]">{t("Attached field evidence")}</h3>
            {(finding.evidence ?? []).length === 0 ? (
              <p className="mt-1 text-xs text-[var(--sq-ink-600)]">{t("No photo attachment logged on source response.")}</p>
            ) : (
              <ul className="mt-2 flex flex-wrap gap-2">
                {(finding.evidence ?? []).map((item) => (
                  <li key={item.id} className="flex items-center gap-1.5 rounded-[5px] border border-[var(--sq-border)] p-2 text-xs">
                    <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                    {item.url ? (
                      <a href={item.url} className="font-semibold text-[var(--sq-blue-700)] hover:underline" target="_blank" rel="noreferrer">
                        {item.fileName ?? t("Evidence")}
                      </a>
                    ) : (
                      <span>{item.fileName ?? t("Evidence")}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="sq-panel p-4">
            <h3 className="text-sm font-semibold text-[var(--sq-ink-950)]">{t("Case activity & audit trail")}</h3>
            {(finding.timeline ?? []).length === 0 ? (
              <p className="mt-1 text-xs text-[var(--sq-ink-600)]">{t("Initial finding creation logged.")}</p>
            ) : (
              <ol className="mt-2 space-y-2">
                {(finding.timeline ?? []).map((entry) => (
                  <li key={entry.id} className="border-s-2 border-[var(--sq-border)] ps-2.5">
                    <p className="text-xs font-semibold text-[var(--sq-ink-900)]">{entry.actionEn ?? entry.note ?? "—"}</p>
                    <p className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--sq-ink-600)]">
                      <Bdi>{entry.at}</Bdi>
                      {entry.actorName ? <span>{entry.actorName}</span> : null}
                      {entry.actorRole ? <span>· {entry.actorRole}</span> : null}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        <aside className="space-y-4 lg:col-span-4">
          <section className="sq-panel p-4">
            <h3 className="text-sm font-semibold text-[var(--sq-ink-950)]">{t("Ownership & SLA")}</h3>
            <dl className="mt-2 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--sq-ink-600)]">{t("Finding owner")}</dt>
                <dd>{finding.ownerName ?? t("Unassigned")}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--sq-ink-600)]">{t("Site")}</dt>
                <dd>{finding.siteName ?? "—"}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--sq-ink-600)]">{t("Raised date")}</dt>
                <dd>
                  <Bdi>{finding.raisedDate}</Bdi>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--sq-ink-600)]">{t("Target due date")}</dt>
                <dd>{finding.dueDate ? <Bdi>{finding.dueDate}</Bdi> : "—"}</dd>
              </div>
            </dl>
          </section>

          <section className="sq-panel p-4">
            <h3 className="text-sm font-semibold text-[var(--sq-ink-950)]">{t("Linked Corrective Actions")}</h3>
            {finding.linkedActionIds.length === 0 ? (
              <div className="mt-1">
                <p className="text-xs font-semibold text-[var(--sq-ink-900)]">{t("No Corrective Action assigned yet")}</p>
                <p className="mt-0.5 text-xs text-[var(--sq-ink-600)]">
                  {t("Assign an action owner and an independent closure reviewer to track remediation.")}
                </p>
              </div>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {finding.linkedActionIds.map((actionId) => (
                  <li key={actionId}>
                    <Link href={`/hse/actions/detail?actionId=${actionId}`} className="text-xs font-semibold text-[var(--sq-blue-700)] hover:underline">
                      {t("Open Corrective Action")}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 flex items-start gap-1.5 rounded-[5px] border border-[var(--sq-border)] bg-[var(--sq-surface-subtle)] p-2 text-[11px] text-[var(--sq-ink-700)]">
              <AlertOctagon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {t("Governance rule: The Corrective Action Assignee and Closure Reviewer must be two separate people.")}
            </p>
          </section>
        </aside>
      </div>

      {dialogOpen ? (
        <CreateActionDialog
          ctx={ctx}
          finding={finding}
          people={people}
          onClose={() => setDialogOpen(false)}
        />
      ) : null}
    </div>
  )
}

function CreateActionDialog({
  ctx,
  finding,
  people,
  onClose,
}: {
  ctx: JourneyContext
  finding: FindingDetail
  people: Person[]
  onClose: () => void
}) {
  const t = useJourneyT()
  const [title, setTitle] = useState(finding.titleEn)
  const [scope, setScope] = useState("")
  const [priority, setPriority] = useState(finding.severity)
  const [assigneeId, setAssigneeId] = useState("")
  const [reviewerId, setReviewerId] = useState("")
  const [dueDate, setDueDate] = useState(finding.dueDate ?? "")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const candidates = useMemo(() => people.filter((person) => person.status !== "suspended"), [people])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [onClose])

  async function submit() {
    const next: Record<string, string> = {}
    if (!title.trim()) next.title = t("A title is required.")
    if (!scope.trim()) next.scope = t("A work scope and verification criteria are required.")
    if (!assigneeId) next.assignee = t("Choose the person who executes the work.")
    if (!reviewerId) next.reviewer = t("Choose an independent closure reviewer.")
    if (assigneeId && reviewerId && assigneeId === reviewerId) next.reviewer = t("Assignee and Closure Reviewer must be distinct people.")
    if (!dueDate) next.dueDate = t("A target closure date is required.")
    setFieldErrors(next)
    if (Object.keys(next).length > 0) return

    setSaving(true)
    setError(null)
    try {
      await createAction(
        { accessToken: ctx.accessToken, tenantId: ctx.tenant?.id },
        {
          findingId: finding.id,
          titleEn: title.trim(),
          scopeDescriptionEn: scope.trim(),
          priority,
          assigneeId,
          reviewerId,
          dueDate,
        },
      )
      ctx.reload()
      onClose()
    } catch (cause) {
      if (cause instanceof JourneyApiError && cause.code === "assignee_equals_reviewer") {
        setFieldErrors({ reviewer: t("Assignee and Closure Reviewer must be distinct people.") })
      } else if (cause instanceof JourneyApiError && cause.code === "due_date_in_past") {
        setFieldErrors({ dueDate: t("The target date cannot be in the past.") })
      } else {
        setError(cause instanceof JourneyApiError ? cause.message : t("The corrective action could not be created."))
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/40 p-4" role="presentation" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-action-title"
        className="w-full max-w-xl rounded-[8px] border border-[var(--sq-border)] bg-white p-4 shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="create-action-title" className="text-base font-semibold text-[var(--sq-ink-950)]">
          {t("Create Corrective Action")}
        </h2>
        <p className="mt-1 text-xs text-[var(--sq-ink-600)]">
          {t("Governance rule: The Corrective Action Assignee and Closure Reviewer must be two separate people.")}
        </p>

        <div className="mt-3 space-y-3">
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Corrective Action Title")} *
            <input
              className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              aria-invalid={Boolean(fieldErrors.title)}
            />
            {fieldErrors.title ? <span className="mt-0.5 block text-[11px] text-[var(--sq-critical-ink)]">{fieldErrors.title}</span> : null}
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Corrective Work Scope & Verification Criteria")} *
            <textarea
              className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
              rows={3}
              value={scope}
              onChange={(event) => setScope(event.target.value)}
              aria-invalid={Boolean(fieldErrors.scope)}
            />
            {fieldErrors.scope ? <span className="mt-0.5 block text-[11px] text-[var(--sq-critical-ink)]">{fieldErrors.scope}</span> : null}
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
              {t("Action Assignee (Executes Work)")} *
              <select
                className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
                value={assigneeId}
                onChange={(event) => setAssigneeId(event.target.value)}
              >
                <option value="">{t("Select a person")}</option>
                {candidates.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </select>
              {fieldErrors.assignee ? <span className="mt-0.5 block text-[11px] text-[var(--sq-critical-ink)]">{fieldErrors.assignee}</span> : null}
            </label>
            <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
              {t("Independent Closure Reviewer")} *
              <select
                className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
                value={reviewerId}
                onChange={(event) => setReviewerId(event.target.value)}
              >
                <option value="">{t("Select a person")}</option>
                {candidates.map((person) => (
                  <option key={person.id} value={person.id} disabled={person.id === assigneeId}>
                    {person.name}
                  </option>
                ))}
              </select>
              {fieldErrors.reviewer ? <span className="mt-0.5 block text-[11px] text-[var(--sq-critical-ink)]">{fieldErrors.reviewer}</span> : null}
            </label>
            <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
              {t("Priority")}
              <select
                className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
                value={priority}
                onChange={(event) => setPriority(event.target.value)}
              >
                {SEVERITY_ORDER.map((value) => (
                  <option key={value} value={value}>
                    {t(value === "critical" ? "Critical" : value === "high" ? "High" : value === "medium" ? "Medium" : "Low")}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
              {t("Target Closure Due Date")}
              <input
                type="date"
                dir="ltr"
                className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
              />
              {fieldErrors.dueDate ? <span className="mt-0.5 block text-[11px] text-[var(--sq-critical-ink)]">{fieldErrors.dueDate}</span> : null}
            </label>
          </div>
        </div>

        {error ? <p className="mt-2 text-xs text-[var(--sq-critical-ink)]">{error}</p> : null}

        <div className="mt-4 flex items-center justify-end gap-2">
          <button type="button" className="sq-btn-secondary" onClick={onClose}>
            {t("Cancel")}
          </button>
          <button type="button" className="sq-btn-primary" onClick={submit} disabled={saving}>
            {saving ? t("Saving") : t("Create Corrective Action")}
          </button>
        </div>
      </div>
    </div>
  )
}
