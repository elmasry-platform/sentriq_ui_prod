"use client"

import Link from "next/link"
import { Suspense } from "react"
import { useSearchParams } from "next/navigation"
import { useEffect, useState } from "react"
import { AlertOctagon, ArrowLeft, ShieldCheck } from "lucide-react"

import { SeverityBadge, StatusBadge } from "@/components/sentriq/journey/Badges"
import { Bdi, Code } from "@/components/sentriq/journey/Bdi"
import { JourneyShell, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { EmptyState, ErrorState, LoadingState } from "@/components/sentriq/states"
import { getAction, JourneyApiError, transitionAction, type ActionSummary } from "@/lib/sentriq/journey/api"
import { useJourneyT } from "@/lib/sentriq/journey/i18n"
import { ACTION_LIFECYCLE, actionLifecycleIndex, statusLabel } from "@/lib/sentriq/journey/status"

/**
 * S21 — Corrective action case file (anchor screen 4b).
 *
 * The screen where the two structural rules become visible:
 *
 * - the assignee can never close their own action, and the server says so with
 *   `self_closure_forbidden`; the button is hidden and the rule is printed;
 * - a closure request needs the reviewer capability, and where the envelope
 *   denies it the reason replaces the buttons instead of disabling them silently;
 * - a return needs a reason of at least five characters (CONTRACT DECISION-3).
 *
 * Every lifecycle call carries the revision the screen read. A 409 is shown as a
 * real conflict state with a reload, never retried behind the user's back.
 */
/** The record id travels in the query string for the same reason as the finding case file (D11). */
export default function ActionDetailPage() {
  return (
    <Suspense fallback={null}>
      <JourneyShell title="Corrective action case file">
        {(ctx) => <ActionScreen ctx={ctx} />}
      </JourneyShell>
    </Suspense>
  )
}

interface ActionDetail extends ActionSummary {
  scopeDescriptionEn?: string | null
  facilityArea?: string | null
  createdDate?: string | null
  responseDueDate?: string | null
  closedDate?: string | null
  evidence?: Array<{ id: string; fileName?: string | null; url?: string | null; kind?: string | null }>
  timeline?: Array<{ id: string; at: string; actorName?: string | null; actorRole?: string | null; actionEn?: string | null; note?: string | null }>
}

function ActionScreen({ ctx }: { ctx: JourneyContext }) {
  const t = useJourneyT()
  const search = useSearchParams()
  const actionId = search?.get("actionId") ?? ""
  const [action, setAction] = useState<ActionDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [conflict, setConflict] = useState(false)
  const [note, setNote] = useState("")
  const [attachEvidence, setAttachEvidence] = useState(false)
  const [returnOpen, setReturnOpen] = useState(false)
  const [returnReason, setReturnReason] = useState("")
  const [returnError, setReturnError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!ctx.tenant || !actionId) return
    let active = true
    setLoading(true)
    setNotFound(false)
    setError(null)
    setConflict(false)
    getAction(actionId, { accessToken: ctx.accessToken, tenantId: ctx.tenant.id })
      .then((result) => {
        if (active) setAction(result as ActionDetail)
      })
      .catch((cause) => {
        if (!active) return
        if (cause instanceof JourneyApiError && cause.status === 404) setNotFound(true)
        else setError(cause instanceof JourneyApiError ? cause.message : "action_unavailable")
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [ctx.accessToken, ctx.tenant, actionId, ctx.reload])

  async function move(to: "in_progress" | "closure_requested" | "closed", body: { note?: string; reason?: string; attachEvidence?: boolean } = {}) {
    if (!action) return
    setBusy(true)
    setError(null)
    setConflict(false)
    try {
      const updated = await transitionAction(action.id, { accessToken: ctx.accessToken, tenantId: ctx.tenant?.id, revision: action.revision }, { to, ...body })
      setAction({ ...action, ...(updated as ActionDetail) })
      setNote("")
      setReturnOpen(false)
      setReturnReason("")
      ctx.reload()
    } catch (cause) {
      if (cause instanceof JourneyApiError && cause.code === "stale_revision") {
        setConflict(true)
      } else if (cause instanceof JourneyApiError && cause.code === "self_closure_forbidden") {
        setError(t("Governance enforcement: Assignees cannot close their own action. Closure verification requires an independent reviewer."))
      } else if (cause instanceof JourneyApiError && cause.code === "reason_required") {
        setReturnError(t("A clear return reason is mandatory before returning a Closure Request to the assignee."))
      } else {
        setError(cause instanceof JourneyApiError ? cause.message : t("The action could not be updated."))
      }
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <LoadingState label={t("Loading")} />
  if (notFound) {
    return (
      <EmptyState
        title={t("Corrective Action not found in active tenant.")}
        hint={t("The record either does not exist or belongs to another company.")}
        action={
          <Link className="sq-btn-secondary" href="/hse/actions">
            {t("Corrective Actions register")}
          </Link>
        }
      />
    )
  }
  if (error && !action) return <ErrorState title={t("The case file could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} />
  if (!action) return <ErrorState title={t("The case file could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} />

  const step = actionLifecycleIndex(action.status)
  const isAssignee = ctx.me.personId === action.assigneeId
  const isReviewer = ctx.me.personId === action.reviewerId
  const canAdvance = ctx.allows("advanceAssignedAction") && (isAssignee || ctx.allows("manageStructure"))
  const closureDecision = ctx.allows("verifyActionClosure")
  const criticalDecision = action.priority === "critical" || action.priority === "high" ? ctx.allows("verifyCriticalClosure") : true
  const reviewerAllowed = closureDecision && criticalDecision && !isAssignee && (isReviewer || ctx.allows("manageStructure"))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/hse/actions" className="mb-1 inline-flex items-center gap-1 text-xs font-semibold text-[var(--sq-blue-700)] hover:underline">
            <ArrowLeft className="sq-rtl-mirror h-3.5 w-3.5" aria-hidden="true" />
            {t("Corrective Actions register")}
          </Link>
          <h2 className="text-lg font-semibold text-[var(--sq-ink-950)]">{action.titleEn}</h2>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--sq-ink-600)]">
            <Code>{action.code}</Code>
            <SeverityBadge severity={action.priority} />
            <StatusBadge status={action.status} />
            {action.facilityArea ? <span>{action.facilityArea}</span> : null}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-1 text-[11px] text-[var(--sq-ink-600)]">
            {t("Origin chain:")}
            <Code>{action.code}</Code>
            <span aria-hidden="true">←</span>
            {action.sourceFindingCode ? <Code>{action.sourceFindingCode}</Code> : <span>—</span>}
            <span aria-hidden="true">←</span>
            {action.sourceInspectionCode ? <Code>{action.sourceInspectionCode}</Code> : <span>—</span>}
          </p>
        </div>
      </div>

      <section className="sq-panel p-3">
        <ol className="flex flex-wrap items-center gap-2">
          {ACTION_LIFECYCLE.map((lifecycleStep, index) => {
            const label = statusLabel(lifecycleStep)
            const current = index === step
            const done = index < step
            return (
              <li key={lifecycleStep} className="flex items-center gap-2">
                <span
                  className={`flex items-center gap-1.5 rounded-[4px] border px-2 py-1 text-xs font-semibold ${
                    current
                      ? "border-[var(--sq-blue-600)] bg-[var(--sq-blue-50)] text-[var(--sq-blue-700)]"
                      : done
                        ? "border-[var(--sq-success-border)] bg-[var(--sq-success-bg)] text-[var(--sq-success-ink)]"
                        : "border-[var(--sq-border)] bg-[var(--sq-surface)] text-[var(--sq-ink-500)]"
                  }`}
                  aria-current={current ? "step" : undefined}
                >
                  {index + 1}. {t(label?.en ?? lifecycleStep)}
                </span>
                {index < ACTION_LIFECYCLE.length - 1 ? <span aria-hidden="true" className="text-[var(--sq-ink-400)]">→</span> : null}
              </li>
            )
          })}
        </ol>
      </section>

      {conflict ? (
        <div className="rounded-[6px] border border-[var(--sq-critical-border)] bg-[var(--sq-critical-bg)] p-3" role="alert">
          <p className="text-sm font-semibold text-[var(--sq-critical-ink)]">{t("This record changed while you were working on it.")}</p>
          <p className="mt-0.5 text-xs text-[var(--sq-critical-ink)]">
            {t("Reload to see the current state before trying again. Nothing was overwritten.")}
          </p>
          <button type="button" className="sq-btn-secondary mt-2" onClick={ctx.reload}>
            {t("Reload the record")}
          </button>
        </div>
      ) : null}

      {action.lastReturnReason ? (
        <div className="rounded-[6px] border border-[var(--sq-warning-border)] bg-[var(--sq-warning-bg)] p-3">
          <p className="text-xs font-semibold text-[var(--sq-warning-ink)]">{t("Returned from Closure Review:")}</p>
          <p className="mt-0.5 text-sm text-[var(--sq-ink-900)]">{action.lastReturnReason}</p>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          <section className="sq-panel p-4">
            <h3 className="text-sm font-semibold text-[var(--sq-ink-950)]">{t("Corrective work scope & traceability")}</h3>
            <p className="mt-1.5 text-sm text-[var(--sq-ink-800)]">{action.scopeDescriptionEn ?? "—"}</p>
            <div className="mt-2 flex flex-wrap gap-3 text-xs">
              {action.sourceFindingCode ? (
                <span className="text-[var(--sq-ink-700)]">
                  {t("Source Finding")}: <Code>{action.sourceFindingCode}</Code>
                </span>
              ) : null}
              {action.sourceInspectionCode ? <span className="text-[var(--sq-ink-600)]">{t("Originating Inspection")}: <Code>{action.sourceInspectionCode}</Code></span> : null}
            </div>
          </section>

          <section className="sq-panel p-4">
            <h3 className="text-sm font-semibold text-[var(--sq-ink-950)]">{t("Remediation & verification evidence")}</h3>
            {(action.evidence ?? []).length === 0 ? (
              <p className="mt-1 text-xs text-[var(--sq-ink-600)]">
                {t("No completion evidence attached yet. Evidence is captured when submitting a Closure Request.")}
              </p>
            ) : (
              <ul className="mt-2 flex flex-wrap gap-2">
                {(action.evidence ?? []).map((item) => (
                  <li key={item.id} className="rounded-[5px] border border-[var(--sq-border)] p-2 text-xs">
                    {item.url ? (
                      <a href={item.url} target="_blank" rel="noreferrer" className="font-semibold text-[var(--sq-blue-700)] hover:underline">
                        {item.fileName ?? t("Evidence")}
                      </a>
                    ) : (
                      item.fileName ?? t("Evidence")
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="sq-panel p-4">
            <h3 className="text-sm font-semibold text-[var(--sq-ink-950)]">{t("Audit history & lifecycle log")}</h3>
            {(action.timeline ?? []).length === 0 ? (
              <p className="mt-1 text-xs text-[var(--sq-ink-600)]">—</p>
            ) : (
              <ol className="mt-2 space-y-2">
                {(action.timeline ?? []).map((entry) => (
                  <li key={entry.id} className="border-s-2 border-[var(--sq-border)] ps-2.5">
                    <p className="text-xs font-semibold text-[var(--sq-ink-900)]">{entry.actionEn ?? "—"}</p>
                    <p className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--sq-ink-600)]">
                      <Bdi>{entry.at}</Bdi>
                      {entry.actorName ? <span>{entry.actorName}</span> : null}
                      {entry.actorRole ? <span>· {entry.actorRole}</span> : null}
                    </p>
                    {entry.note ? <p className="mt-0.5 text-[11px] text-[var(--sq-ink-700)]">{entry.note}</p> : null}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        <aside className="space-y-4 lg:col-span-4">
          <section className="sq-panel p-4">
            <h3 className="text-sm font-semibold text-[var(--sq-ink-950)]">{t("Separation of duties & SLA dates")}</h3>
            <dl className="mt-2 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--sq-ink-600)]">{t("Assignee (Executor)")}</dt>
                <dd>{action.assigneeName ?? "—"}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--sq-ink-600)]">{t("Closure Reviewer")}</dt>
                <dd>{action.reviewerName ?? "—"}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--sq-ink-600)]">{t("Created date")}</dt>
                <dd>{action.createdDate ? <Bdi>{action.createdDate}</Bdi> : "—"}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--sq-ink-600)]">{t("Response due")}</dt>
                <dd>{action.responseDueDate ? <Bdi>{action.responseDueDate}</Bdi> : "—"}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--sq-ink-600)]">{t("Closure due")}</dt>
                <dd>{action.dueDate ? <Bdi>{action.dueDate}</Bdi> : "—"}</dd>
              </div>
              {action.closedDate ? (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[var(--sq-ink-600)]">{t("Verified and closed on")}</dt>
                  <dd>
                    <Bdi>{action.closedDate}</Bdi>
                  </dd>
                </div>
              ) : null}
            </dl>
            <p className="mt-2 flex items-start gap-1.5 rounded-[5px] border border-[var(--sq-border)] bg-[var(--sq-surface-subtle)] p-2 text-[11px] text-[var(--sq-ink-700)]">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {t("Governance enforcement: Assignees cannot close their own action. Closure verification requires an independent reviewer.")}
            </p>
          </section>

          <section className="sq-panel p-4">
            <h3 className="mb-2 text-sm font-semibold text-[var(--sq-ink-950)]">{t("Lifecycle")}</h3>

            {action.status === "closed" ? (
              <p className="text-xs text-[var(--sq-ink-600)]">
                {t("Verified and closed on")} <Bdi>{action.closedDate ?? "—"}</Bdi>
              </p>
            ) : null}

            {action.status === "open" ? (
              canAdvance ? (
                <div>
                  <button type="button" className="sq-btn-primary w-full" disabled={busy} onClick={() => move("in_progress", { note: note || undefined })}>
                    {t("Start Work (Move to In Progress)")}
                  </button>
                  <p className="mt-1 text-[11px] text-[var(--sq-ink-600)]">{t("Acknowledges assignment and logs active remediation.")}</p>
                </div>
              ) : (
                <p className="text-xs text-[var(--sq-ink-600)]">{t("Only the assignee can move this action to in progress.")}</p>
              )
            ) : null}

            {action.status === "in_progress" ? (
              canAdvance ? (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[var(--sq-ink-700)]">{t("Submit work update or request independent closure verification")}</p>
                  <textarea
                    className="w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
                    rows={3}
                    placeholder={t("Describe completed corrective work, parts installed, and verification test...")}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                  />
                  <label className="flex items-center gap-1.5 text-xs text-[var(--sq-ink-700)]">
                    <input type="checkbox" checked={attachEvidence} onChange={(event) => setAttachEvidence(event.target.checked)} />
                    {t("Attach simulated completion photo evidence")}
                  </label>
                  <button
                    type="button"
                    className="sq-btn-primary w-full"
                    disabled={busy || note.trim().length === 0}
                    onClick={() => move("closure_requested", { note: note.trim(), attachEvidence })}
                  >
                    {t("Request Closure Verification")}
                  </button>
                </div>
              ) : (
                <p className="text-xs text-[var(--sq-ink-600)]">{t("Only the assignee can request closure.")}</p>
              )
            ) : null}

            {action.status === "closure_requested" ? (
              reviewerAllowed ? (
                <div className="space-y-2">
                  <p className="text-[11px] text-[var(--sq-ink-600)]">{t("Independent Reviewer check passed (reviewer is distinct from assignee).")}</p>
                  <button type="button" className="sq-btn-primary w-full" disabled={busy} onClick={() => move("closed", { note: note.trim() || undefined })}>
                    {t("Approve & Close Action")}
                  </button>
                  <button type="button" className="sq-btn-secondary w-full" onClick={() => setReturnOpen(true)}>
                    {t("Return to Assignee")}
                  </button>
                </div>
              ) : (
                <div className="rounded-[5px] border border-[var(--sq-critical-border)] bg-[var(--sq-critical-bg)] p-2">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--sq-critical-ink)]">
                    <AlertOctagon className="h-3.5 w-3.5" aria-hidden="true" />
                    {t("Closure Approval Restricted")}
                  </p>
                  <p className="mt-1 text-[11px] text-[var(--sq-critical-ink)]">
                    {isAssignee
                      ? t("Governance enforcement: Assignees cannot close their own action. Closure verification requires an independent reviewer.")
                      : t("Your access envelope does not include closure verification for this priority.")}
                  </p>
                </div>
              )
            ) : null}

            {error ? <p className="mt-2 text-xs text-[var(--sq-critical-ink)]">{error}</p> : null}
          </section>
        </aside>
      </div>

      {returnOpen ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" role="presentation" onClick={() => setReturnOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="return-title"
            className="w-full max-w-md rounded-[8px] border border-[var(--sq-border)] bg-[var(--sq-surface)] p-4 shadow-[0_12px_32px_rgba(14,16,19,0.14)]"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="return-title" className="text-base font-semibold text-[var(--sq-ink-950)]">
              {t("Return Closure Request to Assignee")}
            </h2>
            <label className="mt-3 block text-xs font-semibold text-[var(--sq-ink-700)]">
              {t("Mandatory Return Reason")}
              <textarea
                className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
                rows={3}
                placeholder={t("Explain what physical evidence or field remediation is missing before closure can be approved...")}
                value={returnReason}
                onChange={(event) => {
                  setReturnReason(event.target.value)
                  setReturnError(null)
                }}
                aria-invalid={Boolean(returnError)}
              />
            </label>
            {returnError ? <p className="mt-1 text-xs text-[var(--sq-critical-ink)]">{returnError}</p> : null}
            <div className="mt-4 flex items-center justify-end gap-2">
              <button type="button" className="sq-btn-secondary" onClick={() => setReturnOpen(false)}>
                {t("Cancel")}
              </button>
              <button
                type="button"
                className="sq-btn-primary"
                disabled={busy}
                onClick={() => {
                  // CONTRACT DECISION-3: the return reason is at least five characters.
                  if (returnReason.trim().length < 5) {
                    setReturnError(t("A clear return reason is mandatory before returning a Closure Request to the assignee."))
                    return
                  }
                  void move("in_progress", { reason: returnReason.trim() })
                }}
              >
                {t("Return to Assignee")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
