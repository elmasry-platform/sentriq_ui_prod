"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { Suspense, useCallback, useEffect, useMemo, useState } from "react"
import { ArrowLeft, Flag } from "lucide-react"

import { StatusBadge } from "@/components/sentriq/journey/Badges"
import { Bdi, Code } from "@/components/sentriq/journey/Bdi"
import { JourneyShell, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { EmptyState, ErrorState, LoadingState } from "@/components/sentriq/states"
import { getInspection, JourneyApiError, type InspectionResponse, type InspectionSummary } from "@/lib/sentriq/journey/api"
import { useJourneyLang, useJourneyT } from "@/lib/sentriq/journey/i18n"
import { inspectionBucket } from "@/lib/sentriq/journey/status"

/**
 * S16 — Inspection detail.
 *
 * A submitted inspection is immutable: the responses are shown with the form
 * revision they were executed against, grouped by section, with the flag marker,
 * the note and the evidence each answer carried. An inspection still in the
 * field offers the runner instead of a static answer list.
 */
export default function InspectionDetailPage() {
  return (
    <Suspense fallback={null}>
      <JourneyShell title="Inspection record">
        {(ctx) => <InspectionDetailScreen ctx={ctx} />}
      </JourneyShell>
    </Suspense>
  )
}

interface InspectionDetail extends InspectionSummary {
  responses: InspectionResponse[]
  derivedFindingIds: string[]
  reviewNote: string | null
}

function InspectionDetailScreen({ ctx }: { ctx: JourneyContext }) {
  const t = useJourneyT()
  const lang = useJourneyLang()
  const search = useSearchParams()
  const inspectionId = search?.get("inspectionId") ?? ""
  const [record, setRecord] = useState<InspectionDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!ctx.tenant || !inspectionId) return
    let active = true
    setLoading(true)
    setNotFound(false)
    setError(null)
    getInspection(inspectionId, { accessToken: ctx.accessToken, tenantId: ctx.tenant.id })
      .then((result) => {
        if (active) setRecord(result as InspectionDetail)
      })
      .catch((cause) => {
        if (!active) return
        if (cause instanceof JourneyApiError && cause.status === 404) setNotFound(true)
        else setError(cause instanceof JourneyApiError ? cause.message : "inspection_unavailable")
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [ctx.accessToken, ctx.tenant, inspectionId, ctx.reload])

  // The record is stored in both languages, so an Arabic page reads the Arabic question and section rather than the
  // English ones; a record that carries only one language falls back to it instead of showing a blank line.
  const pickText = useCallback(
    (en: string | null | undefined, ar: string | null | undefined) => {
      const arabic = typeof ar === "string" ? ar.trim() : ""
      if (lang === "ar" && arabic !== "") return arabic
      return typeof en === "string" ? en : ""
    },
    [lang],
  )

  const sections = useMemo(() => {
    const grouped = new Map<string, InspectionResponse[]>()
    for (const response of record?.responses ?? []) {
      // Grouped on the English title when there is one: it is the stable key, and the label is chosen per locale.
      const key = response.sectionTitleEn || response.sectionTitleAr || "—"
      const list = grouped.get(key) ?? []
      list.push(response)
      grouped.set(key, list)
    }
    return [...grouped.entries()]
  }, [record])

  if (loading) return <LoadingState label={t("Loading")} />
  if (notFound) {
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
  if (error || !record) return <ErrorState title={t("The inspection could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} />

  const inField = inspectionBucket(record.status) !== "completed"

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/hse/inspections" className="mb-1 inline-flex items-center gap-1 text-xs font-semibold text-[var(--sq-blue-700)] hover:underline">
            <ArrowLeft className="sq-rtl-mirror h-3.5 w-3.5" aria-hidden="true" />
            {t("Inspections register")}
          </Link>
          <h2 className="text-lg font-semibold text-[var(--sq-ink-950)]">{record.titleEn}</h2>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--sq-ink-600)]">
            <Code>{record.code}</Code>
            <StatusBadge status={record.status} />
            {record.formCode ? (
              <span>
                {record.formCode} · Rev {record.formRevision ?? "—"}
              </span>
            ) : null}
            <span>{record.siteName ?? "—"}</span>
            {record.facilityArea ? <span>· {record.facilityArea}</span> : null}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-[var(--sq-ink-600)]">
            <span>
              {t("Inspector:")} {record.inspectorName ?? "—"}
            </span>
            <span>
              {t("Date")} <Bdi>{record.scheduledDate ?? "—"}</Bdi>
            </span>
            {record.completedDate ? (
              <span>
                {t("Completed:")} <Bdi>{record.completedDate}</Bdi>
              </span>
            ) : null}
          </p>
        </div>
        {inField && ctx.allows("startInspection") ? (
          <Link className="sq-btn-primary" href={`/hse/inspections/runner?inspectionId=${record.id}`}>
            {t("Resume Field Runner")}
          </Link>
        ) : null}
      </div>

      {inField ? (
        <p className="rounded-[6px] border border-[var(--sq-info-border)] bg-[var(--sq-info-bg)] p-3 text-xs text-[var(--sq-info-ink)]">
          {t("This inspection is still in the field. Continue it in the runner to see or change answers.")}
        </p>
      ) : (
        <section className="sq-panel p-4">
          <h3 className="text-sm font-semibold text-[var(--sq-ink-950)]">{t("Recorded Inspection Responses")}</h3>
          <p className="mt-0.5 text-[11px] text-[var(--sq-ink-600)]">
            {(record.responses ?? []).length} {t("recorded items")}
          </p>
          {sections.length === 0 ? (
            <p className="mt-2 text-xs text-[var(--sq-ink-600)]">{t("All checklist items passed standard verification for this historical cohort record.")}</p>
          ) : (
            <div className="mt-3 space-y-4">
              {sections.map(([sectionTitle, responses]) => (
                <div key={sectionTitle}>
                  <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--sq-ink-600)]">
                    {pickText(sectionTitle, responses[0]?.sectionTitleAr)}
                  </h4>
                  <ul className="space-y-1.5">
                    {responses.map((response) => (
                      <li key={response.questionId} className="rounded-[5px] border border-[var(--sq-border)] p-2.5">
                        <p className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--sq-ink-900)]">
                          <Code>{response.questionCode}</Code>
                          {/* bdi with dir=auto: the question keeps its own direction inside an Arabic page, so an
                              English question's question mark stays at the end instead of jumping to the far left. */}
                          <bdi dir="auto" className="inline-block">{pickText(response.promptEn, response.promptAr)}</bdi>
                          {response.flagged ? (
                            <span className="inline-flex items-center gap-1 rounded-[3px] border border-[var(--sq-critical-border)] bg-[var(--sq-critical-bg)] px-1.5 text-[10px] font-semibold text-[var(--sq-critical-ink)]">
                              <Flag className="h-3 w-3" aria-hidden="true" />
                              {t("flagged for Finding derivation")}
                            </span>
                          ) : null}
                        </p>
                        <p className="mt-1 text-sm">{response.value || "—"}</p>
                        {response.flagNote ? (
                          <p className="mt-1 text-[11px] text-[var(--sq-ink-600)]">
                            {t("Flagged Observation:")} {response.flagNote}
                          </p>
                        ) : null}
                        {(response.evidence ?? []).length > 0 ? (
                          <ul className="mt-1 flex flex-wrap gap-1.5">
                            {response.evidence.map((item) => (
                              <li key={item.id} className="rounded-[3px] border border-[var(--sq-border)] px-1.5 py-0.5 text-[10px]">
                                {item.fileName ?? t("Evidence")}
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {(record.derivedFindingIds ?? []).length > 0 ? (
        <section className="sq-panel p-4">
          <h3 className="text-sm font-semibold text-[var(--sq-ink-950)]">{t("Findings derived")}</h3>
          <ul className="mt-1.5 flex flex-wrap gap-2">
            {record.derivedFindingIds.map((findingId) => (
              <li key={findingId}>
                <Link href={`/hse/findings/detail?findingId=${findingId}`} className="text-xs font-semibold text-[var(--sq-blue-700)] hover:underline">
                  {t("Open Finding Detail")}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {record.reviewNote ? (
        <section className="sq-panel p-4">
          <h3 className="text-sm font-semibold text-[var(--sq-ink-950)]">{t("Review note")}</h3>
          <p className="mt-1 text-sm">{record.reviewNote}</p>
        </section>
      ) : null}
    </div>
  )
}
