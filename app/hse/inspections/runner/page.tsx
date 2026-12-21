"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { Suspense, useCallback, useEffect, useMemo, useState } from "react"
import { Camera, Flag } from "lucide-react"

import { Bdi, Code } from "@/components/sentriq/journey/Bdi"
import { JourneyShell, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { EmptyState, ErrorState, LoadingState } from "@/components/sentriq/states"
import {
  getInspection,
  JourneyApiError,
  saveInspectionDraft,
  submitInspection,
  type InspectionResponse,
  type InspectionSummary,
} from "@/lib/sentriq/journey/api"
import { useJourneyT } from "@/lib/sentriq/journey/i18n"
import { SEVERITY_ORDER } from "@/lib/sentriq/journey/severity"

/**
 * S17 — Field inspection runner.
 *
 * Touch-first: every control is at least 48px tall, the actions stick to the
 * bottom of the viewport, and the progress line says answered / total. "Save
 * draft" persists the response array without changing status; "Submit
 * inspection" completes the record and lets the server derive one finding per
 * flagged answer. A flagged answer always carries a severity, so the derived
 * finding cannot arrive without one.
 */
export default function RunnerPage() {
  return (
    <Suspense fallback={null}>
      <JourneyShell title="Field inspection runner">
        {(ctx) => <RunnerScreen ctx={ctx} />}
      </JourneyShell>
    </Suspense>
  )
}

interface InspectionDetail extends InspectionSummary {
  responses: InspectionResponse[]
  revision?: number
}

function RunnerScreen({ ctx }: { ctx: JourneyContext }) {
  const t = useJourneyT()
  const router = useRouter()
  const search = useSearchParams()
  const inspectionId = search?.get("inspectionId") ?? ""
  const [record, setRecord] = useState<InspectionDetail | null>(null)
  const [responses, setResponses] = useState<InspectionResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState<string | null>(null)
  const [conflict, setConflict] = useState(false)
  // The revision the next write must carry: it advances on every save.
  const [revision, setRevision] = useState<number>(0)

  useEffect(() => {
    if (!ctx.tenant || !inspectionId) return
    let active = true
    setLoading(true)
    setError(null)
    getInspection(inspectionId, { accessToken: ctx.accessToken, tenantId: ctx.tenant.id })
      .then((result) => {
        if (!active) return
        const detail = result as InspectionDetail
        setRecord(detail)
        setResponses(detail.responses ?? [])
        setRevision(detail.revision ?? 0)
      })
      .catch((cause) => {
        if (!active) return
        setError(cause instanceof JourneyApiError ? cause.message : "inspection_unavailable")
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [ctx.accessToken, ctx.tenant, inspectionId])

  const answered = useMemo(() => responses.filter((response) => response.value.trim().length > 0).length, [responses])
  const pct = responses.length === 0 ? 0 : Math.round((answered / responses.length) * 100)

  const update = useCallback((questionId: string, patch: Partial<InspectionResponse>) => {
    setResponses((current) => current.map((response) => (response.questionId === questionId ? { ...response, ...patch } : response)))
    setSaved(null)
  }, [])

  async function saveDraft() {
    if (!record) return
    setBusy(true)
    setError(null)
    setConflict(false)
    try {
      const result = await saveInspectionDraft(record.id, { accessToken: ctx.accessToken, tenantId: ctx.tenant?.id }, { responses, revision })
      // Keep the revision the server just returned, or the next save is a 409.
      setRevision(result.revision)
      setSaved(`${result.answeredCount} / ${result.totalCount}`)
    } catch (cause) {
      if (cause instanceof JourneyApiError && cause.code === "stale_revision") setConflict(true)
      else setError(cause instanceof JourneyApiError ? cause.message : t("The draft could not be saved."))
    } finally {
      setBusy(false)
    }
  }

  async function submit() {
    if (!record) return
    const missing = responses.filter((response) => response.value.trim().length === 0)
    if (missing.length > 0) {
      // DECISION-8: the client is strict about required answers even though the
      // server accepts a partial submit; jump to the first one.
      const first = document.querySelector<HTMLElement>(`[data-question="${missing[0].questionId}"]`)
      first?.scrollIntoView({ behavior: "smooth", block: "center" })
      first?.focus()
      setError(t("Answer the remaining questions before submitting, or save a draft and come back."))
      return
    }
    setBusy(true)
    setError(null)
    setConflict(false)
    try {
      const result = await submitInspection(record.id, { accessToken: ctx.accessToken, tenantId: ctx.tenant?.id }, { responses, revision })
      router.push(`/hse/inspections/detail?inspectionId=${record.id}`)
      if (result.derivedFindingIds.length > 0) {
        // The detail screen lists the derived findings; nothing else to do here.
      }
    } catch (cause) {
      if (cause instanceof JourneyApiError && cause.code === "stale_revision") setConflict(true)
      else if (cause instanceof JourneyApiError && cause.code === "required_answers_missing") {
        setError(t("Some required answers are still empty. The server named them; review the highlighted questions."))
      } else setError(cause instanceof JourneyApiError ? cause.message : t("The inspection could not be submitted."))
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <LoadingState label={t("Loading")} />
  if (error && !record) return <ErrorState title={t("The runner could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} />
  if (!record) {
    return (
      <EmptyState
        title={t("Inspection not found in active tenant.")}
        hint={t("The record either does not exist or belongs to another company.")}
        action={
          <Link className="sq-btn-secondary" href="/hse/inspections">
            {t("Inspections register")}
          </Link>
        }
      />
    )
  }

  return (
    <div className="space-y-3 pb-24">
      <header className="sticky top-14 z-20 -mx-3 border-b border-[var(--sq-border)] bg-[var(--sq-canvas)] px-3 py-2 sm:-mx-5 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[var(--sq-ink-950)]">
              <Code>{record.code}</Code>
              <span>{record.titleEn}</span>
            </p>
            <p className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--sq-ink-600)]">
              <span>{record.siteName ?? "—"}</span>
              {record.facilityArea ? <span>· {record.facilityArea}</span> : null}
              <Bdi>{record.scheduledDate ?? ""}</Bdi>
            </p>
          </div>
          <div className="text-end">
            <p className="text-xs font-semibold sq-tabular text-[var(--sq-ink-900)]">
              {answered} / {responses.length} · {pct}%
            </p>
            <div className="mt-1 h-1.5 w-32 overflow-hidden rounded-full bg-[var(--sq-surface-subtle)]">
              <span className="block h-full bg-[var(--sq-blue-600)]" style={{ width: `${pct}%` }} />
            </div>
          </div>
        </div>
      </header>

      {conflict ? (
        <div className="rounded-[6px] border border-[var(--sq-critical-border)] bg-[var(--sq-critical-bg)] p-3" role="alert">
          <p className="text-sm font-semibold text-[var(--sq-critical-ink)]">{t("This inspection changed while you were working on it.")}</p>
          <button type="button" className="sq-btn-secondary mt-2" onClick={ctx.reload}>
            {t("Reload the record")}
          </button>
        </div>
      ) : null}

      <div className="pb-28">
        <ol className="space-y-2.5">
        {responses.map((response) => (
          <li key={response.questionId} data-question={response.questionId} className="sq-panel p-3">
            <p className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--sq-ink-600)]">
              {response.sectionTitleEn}
            </p>
            <p className="mt-1 flex flex-wrap items-baseline gap-2 text-base font-medium text-[var(--sq-ink-950)]">
              <Code>{response.questionCode}</Code>
              {response.promptEn}
            </p>

            <div className="mt-2 flex flex-wrap gap-2">
              {/* Every question gets the compliant / non-compliant pair plus a free
                  text field: the response carries no field type, and a runner that
                  guesses one would hide the control a worker needs in the field. */}
              <>
                  <button
                    type="button"
                    className={`min-h-[50px] flex-1 rounded-[6px] border px-3 text-sm font-semibold ${response.value === "yes" ? "border-[var(--sq-success-border)] bg-[var(--sq-success-bg)] text-[var(--sq-success-ink)]" : "border-[var(--sq-border-strong)] bg-[var(--sq-surface)]"}`}
                    onClick={() => update(response.questionId, { value: "yes" })}
                  >
                    {t("Yes — Compliant")}
                  </button>
                  <button
                    type="button"
                    className={`min-h-[50px] flex-1 rounded-[6px] border px-3 text-sm font-semibold ${response.value === "no" ? "border-[var(--sq-critical-border)] bg-[var(--sq-critical-bg)] text-[var(--sq-critical-ink)]" : "border-[var(--sq-border-strong)] bg-[var(--sq-surface)]"}`}
                    onClick={() => update(response.questionId, { value: "no" })}
                  >
                    {t("No — Non-Compliant")}
                  </button>
              </>
              <input
                className="min-h-[50px] w-full rounded-[6px] border border-[var(--sq-border-strong)] px-3 text-sm"
                placeholder={t("Enter field measurement or reading...")}
                value={response.value === "yes" || response.value === "no" ? "" : response.value}
                onChange={(event) => update(response.questionId, { value: event.target.value })}
                aria-label={response.promptEn}
              />
            </div>

            <label className="mt-2 flex items-center gap-2 text-xs font-semibold text-[var(--sq-ink-800)]">
              <input
                type="checkbox"
                checked={response.flagged}
                onChange={(event) => update(response.questionId, { flagged: event.target.checked, suggestedSeverity: event.target.checked ? (response.suggestedSeverity ?? "medium") : response.suggestedSeverity })}
              />
              <Flag className="h-3.5 w-3.5" aria-hidden="true" />
              {t("Flag answer to derive a Finding")}
            </label>

            {response.flagged ? (
              <div className="mt-2 space-y-2 rounded-[6px] border border-[var(--sq-critical-border)] bg-[var(--sq-critical-bg)] p-2.5">
                <p className="text-[11px] text-[var(--sq-critical-ink)]">
                  {t("Flagged response — submitting will create a linked Finding traced to this question.")}
                </p>
                <textarea
                  className="min-h-[46px] w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
                  placeholder={t("Describe the non-conformance observed on site...")}
                  value={response.flagNote ?? ""}
                  onChange={(event) => update(response.questionId, { flagNote: event.target.value })}
                />
                <label className="flex items-center gap-2 text-[11px] font-semibold text-[var(--sq-ink-800)]">
                  {t("Suggested severity (from the question, change it if it is wrong)")}
                  <select
                    className="min-h-[46px] rounded-[5px] border border-[var(--sq-border-strong)] px-2 text-sm"
                    value={response.suggestedSeverity ?? "medium"}
                    onChange={(event) => update(response.questionId, { suggestedSeverity: event.target.value })}
                  >
                    {SEVERITY_ORDER.map((value) => (
                      <option key={value} value={value}>
                        {t(value === "critical" ? "Critical" : value === "high" ? "High" : value === "medium" ? "Medium" : "Low")}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            ) : null}

            <button
              type="button"
              className="mt-2 inline-flex min-h-[46px] items-center gap-1.5 rounded-[6px] border border-[var(--sq-border-strong)] px-3 text-xs font-semibold text-[var(--sq-ink-800)]"
              onClick={() =>
                update(response.questionId, {
                  evidence: [
                    ...response.evidence,
                    { id: `local-${response.evidence.length + 1}`, fileName: `field-photo-${response.evidence.length + 1}.jpg`, url: null },
                  ],
                })
              }
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              {t("Attach Simulated Photo")}
              {response.evidence.length > 0 ? <span className="sq-tabular">({response.evidence.length})</span> : null}
            </button>
          </li>
        ))}
      </ol>

      {error ? <p className="text-xs text-[var(--sq-critical-ink)]">{error}</p> : null}

      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--sq-border)] bg-[var(--sq-surface)] px-3 py-2 sm:px-5">
        <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-2">
          <p className="text-[11px] text-[var(--sq-ink-600)]">
            {saved ? (
              <span>
                {t("Saved")} <Bdi>{saved}</Bdi>
              </span>
            ) : (
              t("Drafts save to the server; nothing is kept in the browser.")
            )}
          </p>
          <div className="flex items-center gap-2">
            <button type="button" className="sq-btn-secondary min-h-[46px]" onClick={saveDraft} disabled={busy}>
              {t("Save Progress")}
            </button>
            <button type="button" className="sq-btn-primary min-h-[46px]" onClick={submit} disabled={busy}>
              {t("Submit inspection")}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
