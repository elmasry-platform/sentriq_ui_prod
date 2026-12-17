"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"

import { Code } from "@/components/sentriq/journey/Bdi"
import { JourneyShell, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { EmptyState, ErrorState, LoadingState } from "@/components/sentriq/states"
import {
  createInspection,
  JourneyApiError,
  listForms,
  listPeople,
  listSites,
  type CompanyFormSummary,
  type Person,
  type Site,
} from "@/lib/sentriq/journey/api"
import { useJourneyT } from "@/lib/sentriq/journey/i18n"

/**
 * S15 — Start New Field Inspection.
 *
 * Only published company forms can start an inspection, and a delegated admin
 * only sees the sites in their envelope. When either is missing the screen says
 * exactly what to fix instead of offering a dead form.
 */
export default function NewInspectionPage() {
  return (
    <JourneyShell title="Start New Field Inspection" subtitle="Select a published Company Form and an operational Site by human-readable name and code.">
      {(ctx) => <NewInspectionScreen ctx={ctx} />}
    </JourneyShell>
  )
}

function NewInspectionScreen({ ctx }: { ctx: JourneyContext }) {
  const t = useJourneyT()
  const router = useRouter()
  const [forms, setForms] = useState<CompanyFormSummary[]>([])
  const [sites, setSites] = useState<Site[]>([])
  const [people, setPeople] = useState<Person[]>([])
  const [formId, setFormId] = useState("")
  const [siteId, setSiteId] = useState("")
  const [facilityArea, setFacilityArea] = useState("")
  const [inspectorId, setInspectorId] = useState("")
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [starting, setStarting] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)

  const delegated = ctx.capabilities.delegatedSiteIds ?? []

  useEffect(() => {
    if (!ctx.tenant) {
      setLoading(false)
      return
    }
    let active = true
    setLoading(true)
    Promise.all([
      // The route has no status filter (an unknown query parameter is a 400), so the published filter is applied here.
      listForms({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id, query: { limit: 100 } }),
      listSites({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id, query: { limit: 100 } }),
      listPeople({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id, query: { limit: 100 } }),
    ])
      .then(([formPage, sitePage, peoplePage]) => {
        if (!active) return
        setForms((formPage.items ?? []).filter((form) => form.status === "published"))
        setSites(sitePage.items ?? [])
        setPeople(peoplePage.items ?? [])
        setInspectorId(ctx.me.personId)
      })
      .catch((cause) => {
        if (!active) return
        setError(cause instanceof JourneyApiError ? cause.message : "setup_unavailable")
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [ctx.accessToken, ctx.tenant, ctx.me.personId])

  const inScope = delegated.length > 0 ? sites.filter((site) => delegated.includes(site.id)) : sites

  if (loading) return <LoadingState label={t("Loading")} />
  if (error) return <ErrorState title={t("The start screen could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} />

  if (forms.length === 0 || inScope.length === 0) {
    return (
      <EmptyState
        title={t("Required Site or Published Form Setup Missing")}
        hint={t("Before starting a field inspection, configure at least one operational Site and publish at least one Company Form.")}
        action={
          <div className="flex flex-wrap gap-2">
            <Link className="sq-btn-secondary" href="/company/sites">
              {t("Configure Sites")}
            </Link>
            <Link className="sq-btn-primary" href="/hse/library">
              {t("Copy Form from Library")}
            </Link>
          </div>
        }
      />
    )
  }

  async function start() {
    if (!ctx.tenant) return
    if (!formId || !siteId) {
      setStartError(t("Choose a published form and a site."))
      return
    }
    setStarting(true)
    setStartError(null)
    try {
      const created = await createInspection(
        { accessToken: ctx.accessToken, tenantId: ctx.tenant.id },
        {
          formId,
          siteId,
          facilityArea: facilityArea.trim() || null,
          inspectorId: inspectorId || null,
        },
      )
      router.push(`/hse/inspections/runner?inspectionId=${created.id}`)
    } catch (cause) {
      if (cause instanceof JourneyApiError && cause.code === "site_outside_delegation") {
        setStartError(t("That site is outside your delegated envelope."))
      } else if (cause instanceof JourneyApiError && cause.code === "form_not_published") {
        setStartError(t("That form revision is no longer published."))
      } else {
        setStartError(cause instanceof JourneyApiError ? cause.message : t("The inspection could not be started."))
      }
    } finally {
      setStarting(false)
    }
  }

  return (
    <div className="space-y-4">
      <section className="sq-panel p-4">
        <h2 className="text-sm font-semibold text-[var(--sq-ink-950)]">{t("1. Select Published Form Template")}</h2>
        <ul className="mt-2 space-y-2">
          {forms.map((form) => (
            <li key={form.id}>
              <label className={`flex cursor-pointer items-start gap-2 rounded-[6px] border p-2.5 ${formId === form.id ? "border-[var(--sq-blue-600)] bg-[var(--sq-blue-50)]" : "border-[var(--sq-border)]"}`}>
                <input type="radio" name="form" value={form.id} checked={formId === form.id} onChange={() => setFormId(form.id)} className="mt-1" />
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">{form.titleEn}</span>
                    <Code>{form.code}</Code>
                    <span className="text-[11px] text-[var(--sq-ink-600)]">Rev {form.revision}</span>
                  </span>
                  <span className="mt-0.5 block text-[11px] text-[var(--sq-ink-600)]">
                    {form.ownerName ? `${t("Owner:")} ${form.ownerName}` : ""}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </section>

      <section className="sq-panel p-4">
        <h2 className="text-sm font-semibold text-[var(--sq-ink-950)]">{t("2. Select Operational Site")}</h2>
        <ul className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-2">
          {inScope.map((site) => (
            <li key={site.id}>
              <label className={`flex cursor-pointer items-start gap-2 rounded-[6px] border p-2.5 ${siteId === site.id ? "border-[var(--sq-blue-600)] bg-[var(--sq-blue-50)]" : "border-[var(--sq-border)]"}`}>
                <input type="radio" name="site" value={site.id} checked={siteId === site.id} onChange={() => setSiteId(site.id)} className="mt-1" />
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">{site.name}</span>
                    <Code>{site.code}</Code>
                  </span>
                  {site.location ? <span className="mt-0.5 block text-[11px] text-[var(--sq-ink-600)]">{site.location}</span> : null}
                </span>
              </label>
            </li>
          ))}
        </ul>
      </section>

      <section className="sq-panel p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Specific Bay / Facility Area")}
            <input
              className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
              value={facilityArea}
              onChange={(event) => setFacilityArea(event.target.value)}
              placeholder={t("e.g. Welding Bay 3 / Manifold East")}
            />
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Assigned Inspector")}
            <select
              className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
              value={inspectorId}
              onChange={(event) => setInspectorId(event.target.value)}
            >
              {people.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {startError ? <p className="mt-2 text-xs text-[var(--sq-critical-ink)]">{startError}</p> : null}

        <div className="mt-3 flex items-center justify-end gap-2">
          <Link className="sq-btn-secondary" href="/hse/inspections">
            {t("Cancel")}
          </Link>
          <button type="button" className="sq-btn-primary" onClick={start} disabled={starting}>
            {starting ? t("Starting") : t("Launch Field Inspection Runner")}
          </button>
        </div>
      </section>
    </div>
  )
}
