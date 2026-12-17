"use client"

import { useEffect, useMemo, useState } from "react"
import { Plus } from "lucide-react"

import { Chip } from "@/components/sentriq/journey/Badges"
import { Code } from "@/components/sentriq/journey/Bdi"
import { JourneyShell, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { EmptyState, ErrorState, LoadingState } from "@/components/sentriq/states"
import {
  createOrgUnit,
  JourneyApiError,
  listEngagements,
  listOrgUnits,
  listSites,
  setOrgUnitSites,
  updateOrgUnit,
  type OrgUnit,
  type Site,
} from "@/lib/sentriq/journey/api"
import { useJourneyT } from "@/lib/sentriq/journey/i18n"
import { useJourneyHead } from "@/lib/sentriq/journey/i18n"

/**
 * S04 — Organizational units.
 *
 * The unit register plus the explicit many-to-many site link. A unit may link to
 * many sites and a site to many units; removing a link deletes neither record.
 */
export default function OrgUnitsPage() {
  return (
    <JourneyShell title="Organizational Units" subtitle="Units link to sites many-to-many: removing a link never deletes the unit or the site.">
      {(ctx) => <OrgUnitsScreen ctx={ctx} />}
    </JourneyShell>
  )
}

interface FormState {
  id: string | null
  code: string
  name: string
  nameAr: string
  description: string
  siteIds: string[]
}

const EMPTY: FormState = { id: null, code: "", name: "", nameAr: "", description: "", siteIds: [] }

function OrgUnitsScreen({ ctx }: { ctx: JourneyContext }) {
  const t = useJourneyT()
  const head = useJourneyHead()
  const [units, setUnits] = useState<OrgUnit[]>([])
  const [sites, setSites] = useState<Site[]>([])
  const [engagementCounts, setEngagementCounts] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState<FormState | null>(null)
  const canManage = ctx.allows("manageStructure")

  useEffect(() => {
    if (!ctx.tenant) {
      setLoading(false)
      return
    }
    let active = true
    setLoading(true)
    Promise.all([
      listOrgUnits({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id, query: { limit: 100 } }),
      listSites({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id, query: { limit: 100 } }),
      listEngagements({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id, query: { status: "active", limit: 100 } }),
    ])
      .then(([unitPage, sitePage, engagementPage]) => {
        if (!active) return
        setUnits(unitPage.items ?? [])
        setSites(sitePage.items ?? [])
        const counts: Record<string, number> = {}
        for (const engagement of engagementPage.items ?? []) {
          counts[engagement.orgUnitId] = (counts[engagement.orgUnitId] ?? 0) + 1
        }
        setEngagementCounts(counts)
      })
      .catch((cause) => {
        if (!active) return
        setError(cause instanceof JourneyApiError ? cause.message : "org_units_unavailable")
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [ctx.accessToken, ctx.tenant, ctx.reload])

  const siteNames = useMemo(() => new Map(sites.map((site) => [site.id, site.name])), [sites])

  if (loading) return <LoadingState label={t("Loading")} />
  if (error) return <ErrorState title={t("The unit register could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} />

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs text-[var(--sq-ink-600)]">
          {units.length} {t("units")}
        </span>
        {canManage ? (
          <button type="button" className="sq-btn-primary" onClick={() => setForm({ ...EMPTY })}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t("Add Unit")}
          </button>
        ) : (
          <span className="text-xs text-[var(--sq-ink-600)]">{t("Your access envelope is read-only for structure.")}</span>
        )}
      </div>

      {units.length === 0 ? (
        <EmptyState title={t("No organizational units yet")} hint={t("Add the first unit and link it to one or more sites.")} />
      ) : (
        <section className="sq-panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-[var(--sq-surface-subtle)] text-[11px] uppercase tracking-wide text-[var(--sq-ink-600)]">
                  {head(["Organizational Unit", "Linked Sites (Many-to-Many)", "Active Engagements", "Actions"]).map((label) => (
                    <th key={label} className="px-4 py-2 text-start font-semibold">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sq-border-subtle)]">
                {units.map((unit) => (
                  <tr key={unit.id}>
                    <td className="px-4 py-2">
                      <p className="font-medium">{unit.name}</p>
                      <p className="flex items-center gap-2 text-[11px] text-[var(--sq-ink-600)]">
                        <Code>{unit.code}</Code>
                        {unit.description ? <span>{unit.description}</span> : null}
                      </p>
                    </td>
                    <td className="px-4 py-2">
                      {unit.siteIds.length === 0 ? (
                        <span className="text-[var(--sq-ink-500)]">{t("None linked")}</span>
                      ) : (
                        <span className="flex flex-wrap gap-1">
                          {unit.siteIds.map((siteId) => (
                            <Chip key={siteId}>{siteNames.get(siteId) ?? siteId}</Chip>
                          ))}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2 sq-tabular">{engagementCounts[unit.id] ?? 0}</td>
                    <td className="px-4 py-2">
                      {canManage ? (
                        <button
                          type="button"
                          className="text-xs font-semibold text-[var(--sq-blue-700)] hover:underline"
                          onClick={() =>
                            setForm({
                              id: unit.id,
                              code: unit.code,
                              name: unit.name,
                              nameAr: unit.nameAr ?? "",
                              description: unit.description ?? "",
                              siteIds: unit.siteIds,
                            })
                          }
                        >
                          {t("Manage Linked Sites")}
                        </button>
                      ) : (
                        <span className="text-[11px] text-[var(--sq-ink-500)]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {form ? (
        <UnitDialog ctx={ctx} form={form} sites={sites} onClose={() => setForm(null)} />
      ) : null}
    </div>
  )
}

function UnitDialog({ ctx, form, sites, onClose }: { ctx: JourneyContext; form: FormState; sites: Site[]; onClose: () => void }) {
  const t = useJourneyT()
  const [state, setState] = useState<FormState>(form)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [onClose])

  async function save() {
    if (!state.name.trim() || !state.code.trim()) {
      setError(t("Unit name and code are required."))
      return
    }
    setSaving(true)
    setError(null)
    const body = {
      code: state.code.trim().toUpperCase(),
      name: state.name.trim(),
      nameAr: state.nameAr.trim() || state.name.trim(),
      description: state.description.trim() || null,
      descriptionAr: null,
      linkedSiteIds: state.siteIds,
    }
    try {
      if (state.id) {
        await updateOrgUnit(state.id, { accessToken: ctx.accessToken, tenantId: ctx.tenant?.id }, body)
        await setOrgUnitSites(state.id, { accessToken: ctx.accessToken, tenantId: ctx.tenant?.id }, state.siteIds)
      } else {
        await createOrgUnit({ accessToken: ctx.accessToken, tenantId: ctx.tenant?.id }, body)
      }
      ctx.reload()
      onClose()
    } catch (cause) {
      setError(cause instanceof JourneyApiError ? cause.message : t("The unit could not be saved."))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" role="presentation" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="unit-title"
        className="w-full max-w-lg rounded-[8px] border border-[var(--sq-border)] bg-[var(--sq-surface)] p-4 shadow-[0_12px_32px_rgba(14,16,19,0.14)]"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="unit-title" className="text-base font-semibold text-[var(--sq-ink-950)]">
          {state.id ? t("Edit Unit") : t("Add Unit")}
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Unit Name (English)")} *
            <input className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" value={state.name} onChange={(event) => setState({ ...state, name: event.target.value })} />
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Unit Code")} *
            <input
              dir="ltr"
              className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 font-mono text-sm"
              value={state.code}
              onChange={(event) => setState({ ...state, code: event.target.value.toUpperCase() })}
            />
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Unit Name (Arabic)")}
            <input dir="rtl" className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" value={state.nameAr} onChange={(event) => setState({ ...state, nameAr: event.target.value })} />
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Operational Scope")}
            <input className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" value={state.description} onChange={(event) => setState({ ...state, description: event.target.value })} />
          </label>
        </div>

        <fieldset className="mt-3">
          <legend className="text-xs font-semibold text-[var(--sq-ink-700)]">{t("Manage Linked Sites")}</legend>
          {sites.length === 0 ? (
            <p className="mt-1 text-xs text-[var(--sq-ink-600)]">{t("No operational sites to link yet.")}</p>
          ) : (
            <ul className="mt-1 grid grid-cols-1 gap-1 sm:grid-cols-2">
              {sites.map((site) => (
                <li key={site.id}>
                  <label className="flex items-center gap-2 text-xs text-[var(--sq-ink-800)]">
                    <input
                      type="checkbox"
                      checked={state.siteIds.includes(site.id)}
                      onChange={(event) =>
                        setState({
                          ...state,
                          siteIds: event.target.checked ? [...state.siteIds, site.id] : state.siteIds.filter((id) => id !== site.id),
                        })
                      }
                    />
                    {site.name}
                  </label>
                </li>
              ))}
            </ul>
          )}
        </fieldset>

        {error ? <p className="mt-2 text-xs text-[var(--sq-critical-ink)]">{error}</p> : null}

        <div className="mt-4 flex items-center justify-end gap-2">
          <button type="button" className="sq-btn-secondary" onClick={onClose}>
            {t("Cancel")}
          </button>
          <button type="button" className="sq-btn-primary" onClick={save} disabled={saving}>
            {saving ? t("Saving") : t("Save Unit")}
          </button>
        </div>
      </div>
    </div>
  )
}
