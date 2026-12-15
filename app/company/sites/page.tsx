"use client"

import { useEffect, useMemo, useState } from "react"
import { Pencil, Plus } from "lucide-react"

import { Chip, StatusBadge } from "@/components/sentriq/journey/Badges"
import { Bdi, Code } from "@/components/sentriq/journey/Bdi"
import { JourneyShell, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { EmptyState, ErrorState, LoadingState } from "@/components/sentriq/states"
import { createSite, getCompanyHomeDashboard, JourneyApiError, listSites, updateSite, type Site } from "@/lib/sentriq/journey/api"
import { useJourneyT } from "@/lib/sentriq/journey/i18n"

/**
 * S03 — Operational Sites.
 *
 * Sites are identified by a human-readable name and an operational code, never a
 * raw UUID. Creating and editing is gated on the structure capability; every
 * other persona reads the register. Rollup columns (linked units, people,
 * coverage, open findings) come from the company-home dashboard, so the numbers
 * here are the same numbers the home screen shows.
 */
export default function SitesPage() {
  return (
    <JourneyShell
      title="Operational Sites"
      subtitle="Sites are identified by human-readable names and operational codes — never raw UUIDs. Linked many-to-many with Organizational Units."
    >
      {(ctx) => <SitesScreen ctx={ctx} />}
    </JourneyShell>
  )
}

interface SiteFormState {
  id: string | null
  name: string
  code: string
  nameAr: string
  location: string
  locationAr: string
  siteLeadName: string
  status: "active" | "commissioning"
}

const EMPTY_FORM: SiteFormState = {
  id: null,
  name: "",
  code: "",
  nameAr: "",
  location: "",
  locationAr: "",
  siteLeadName: "",
  status: "active",
}

function SitesScreen({ ctx }: { ctx: JourneyContext }) {
  const t = useJourneyT()
  const [sites, setSites] = useState<Site[]>([])
  const [rollups, setRollups] = useState<Record<string, { orgUnitLinkCount: number; peopleCount: number; supervisorCoveragePct: number; openFindingsCount: number }>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState("")
  const [form, setForm] = useState<SiteFormState | null>(null)
  const canManage = ctx.allows("manageStructure")

  useEffect(() => {
    if (!ctx.tenant) {
      setLoading(false)
      return
    }
    let active = true
    setLoading(true)
    setError(null)
    listSites({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id, query: { limit: 100 } })
      .then((page) => {
        if (active) setSites(page.items ?? [])
      })
      .catch((cause) => {
        if (!active) return
        setError(cause instanceof JourneyApiError ? cause.message : "sites_unavailable")
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    // Rollups: the dashboard already computes them per site; a failure here only
    // costs the rollup columns, never the register.
    getCompanyHomeDashboard({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id })
      .then((dashboard) => {
        if (!active) return
        const next: Record<string, { orgUnitLinkCount: number; peopleCount: number; supervisorCoveragePct: number; openFindingsCount: number }> = {}
        for (const row of dashboard.siteRollups) next[row.siteId] = row
        setRollups(next)
      })
      .catch(() => {
        if (active) setRollups({})
      })
    return () => {
      active = false
    }
  }, [ctx.accessToken, ctx.tenant, ctx.reload])

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return sites
    return sites.filter((site) =>
      [site.name, site.nameAr ?? "", site.code, site.location ?? ""].some((value) => value.toLowerCase().includes(needle)),
    )
  }, [sites, query])

  if (loading) return <LoadingState label={t("Loading")} />
  if (error) return <ErrorState title={t("The site register could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} />

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <input
            type="search"
            className="w-64 rounded-[5px] border border-[var(--sq-border-strong)] bg-white px-2 py-1.5 text-sm"
            placeholder={t("Filter by site name, code, or area...")}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label={t("Filter by site name, code, or area...")}
          />
          <span className="text-xs text-[var(--sq-ink-600)]">
            {shown.length} {t("sites shown")}
          </span>
        </div>
        {canManage ? (
          <button type="button" className="sq-btn-primary" onClick={() => setForm({ ...EMPTY_FORM })}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t("Add Site")}
          </button>
        ) : (
          <span className="text-xs text-[var(--sq-ink-600)]">{t("Your access envelope is read-only for structure.")}</span>
        )}
      </div>

      {sites.length === 0 ? (
        <EmptyState
          title={t("No operational sites configured yet")}
          hint={t("Create your first operational Site with a human-readable code (e.g. NSM-PN) before linking Organizational Units or starting field inspections.")}
          action={
            canManage ? (
              <button type="button" className="sq-btn-primary" onClick={() => setForm({ ...EMPTY_FORM })}>
                {t("Create First Site")}
              </button>
            ) : undefined
          }
        />
      ) : (
        <section className="sq-panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-[var(--sq-surface-subtle)] text-[11px] uppercase tracking-wide text-[var(--sq-ink-600)]">
                  <th className="px-4 py-2 text-start font-semibold">{t("Site & Code")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Linked Org Units")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("People")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Supervisor Coverage")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Open Findings")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Status")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sq-border-subtle)]">
                {shown.map((site) => {
                  const rollup = rollups[site.id]
                  return (
                    <tr key={site.id}>
                      <td className="px-4 py-2">
                        <p className="font-medium text-[var(--sq-ink-900)]">{site.name}</p>
                        <p className="flex items-center gap-2 text-[11px] text-[var(--sq-ink-600)]">
                          <Code>{site.code}</Code>
                          {site.location ? <span>{site.location}</span> : null}
                        </p>
                      </td>
                      <td className="px-4 py-2">
                        {rollup && rollup.orgUnitLinkCount > 0 ? (
                          <span className="sq-tabular">
                            {rollup.orgUnitLinkCount} {t("units linked")}
                          </span>
                        ) : (
                          <span className="text-[var(--sq-ink-500)]">{t("None linked")}</span>
                        )}
                      </td>
                      <td className="px-4 py-2 sq-tabular">{rollup ? rollup.peopleCount : "—"}</td>
                      <td className="px-4 py-2 sq-tabular">{rollup ? `${rollup.supervisorCoveragePct}%` : "—"}</td>
                      <td className="px-4 py-2 sq-tabular">{rollup ? rollup.openFindingsCount : "—"}</td>
                      <td className="px-4 py-2">
                        <StatusBadge status={site.status} />
                      </td>
                      <td className="px-4 py-2">
                        <div className="flex items-center gap-2">
                          {canManage ? (
                            <button
                              type="button"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--sq-blue-700)] hover:underline"
                              onClick={() =>
                                setForm({
                                  id: site.id,
                                  name: site.name,
                                  code: site.code,
                                  nameAr: site.nameAr ?? "",
                                  location: site.location ?? "",
                                  locationAr: site.locationAr ?? "",
                                  siteLeadName: site.siteLeadName ?? "",
                                  status: site.status === "commissioning" ? "commissioning" : "active",
                                })
                              }
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              {t("Edit")}
                            </button>
                          ) : null}
                          <Chip>
                            <Bdi>{site.siteLeadName ?? "—"}</Bdi>
                          </Chip>
                        </div>
                      </td>
                    </tr>
                  )
                })}
                {shown.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-6 text-center text-sm text-[var(--sq-ink-600)]">
                      {t("No site matches this filter.")}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {form ? <SiteDialog ctx={ctx} form={form} onClose={() => setForm(null)} /> : null}
    </div>
  )
}

/**
 * Create/edit a site. The code is upper-cased and trimmed, the Arabic name falls
 * back to the English name, and the location Arabic falls back to English, so a
 * half-translated record never reaches the database.
 */
function SiteDialog({ ctx, form, onClose }: { ctx: JourneyContext; form: SiteFormState; onClose: () => void }) {
  const t = useJourneyT()
  const [state, setState] = useState<SiteFormState>(form)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [onClose])

  async function save() {
    const nextFieldErrors: Record<string, string> = {}
    if (!state.name.trim()) nextFieldErrors.name = t("Site Name (English) is required.")
    if (!state.code.trim()) nextFieldErrors.code = t("Site Code is required.")
    setFieldErrors(nextFieldErrors)
    if (Object.keys(nextFieldErrors).length > 0) return

    setSaving(true)
    setError(null)
    const body = {
      name: state.name.trim(),
      nameAr: state.nameAr.trim() || state.name.trim(),
      code: state.code.trim().toUpperCase(),
      location: state.location.trim() || null,
      locationAr: state.locationAr.trim() || state.location.trim() || null,
      siteLeadName: state.siteLeadName.trim() || null,
      status: state.status,
    }
    try {
      if (state.id) {
        await updateSite(state.id, { accessToken: ctx.accessToken, tenantId: ctx.tenant?.id }, body)
      } else {
        await createSite({ accessToken: ctx.accessToken, tenantId: ctx.tenant?.id }, body)
      }
      ctx.reload()
      onClose()
    } catch (cause) {
      if (cause instanceof JourneyApiError && cause.code === "code_taken") {
        setFieldErrors({ code: t("This site code is already used in this company.") })
      } else {
        setError(cause instanceof JourneyApiError ? cause.message : t("The site could not be saved."))
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" role="presentation" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="site-dialog-title"
        className="w-full max-w-lg rounded-[8px] border border-[var(--sq-border)] bg-white p-4 shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="site-dialog-title" className="text-base font-semibold text-[var(--sq-ink-950)]">
          {state.id ? t("Edit Site") : t("Create Operational Site")}
        </h2>
        <p className="mt-1 text-xs text-[var(--sq-ink-600)]">
          {t("Define a clear human-readable name and short operational site code.")}
        </p>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Site Name (English)")} *
            <input
              className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
              value={state.name}
              onChange={(event) => setState({ ...state, name: event.target.value })}
              aria-invalid={Boolean(fieldErrors.name)}
            />
            {fieldErrors.name ? <span className="mt-0.5 block text-[11px] text-[var(--sq-critical-ink)]">{fieldErrors.name}</span> : null}
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Site Code")} *
            <input
              dir="ltr"
              className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 font-mono text-sm"
              value={state.code}
              onChange={(event) => setState({ ...state, code: event.target.value.toUpperCase() })}
              aria-invalid={Boolean(fieldErrors.code)}
            />
            {fieldErrors.code ? <span className="mt-0.5 block text-[11px] text-[var(--sq-critical-ink)]">{fieldErrors.code}</span> : null}
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Site Name (Arabic)")}
            <input
              dir="rtl"
              className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
              value={state.nameAr}
              onChange={(event) => setState({ ...state, nameAr: event.target.value })}
            />
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Facility Location / Sector")}
            <input
              className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
              value={state.location}
              onChange={(event) => setState({ ...state, location: event.target.value })}
            />
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Site Lead")}
            <input
              className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
              value={state.siteLeadName}
              onChange={(event) => setState({ ...state, siteLeadName: event.target.value })}
            />
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Operational Status")}
            <select
              className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
              value={state.status}
              onChange={(event) => setState({ ...state, status: event.target.value as "active" | "commissioning" })}
            >
              <option value="active">{t("Active")}</option>
              <option value="commissioning">{t("Commissioning")}</option>
            </select>
          </label>
        </div>

        {error ? <p className="mt-2 text-xs text-[var(--sq-critical-ink)]">{error}</p> : null}

        <div className="mt-4 flex items-center justify-end gap-2">
          <button type="button" className="sq-btn-secondary" onClick={onClose}>
            {t("Cancel")}
          </button>
          <button type="button" className="sq-btn-primary" onClick={save} disabled={saving}>
            {saving ? t("Saving") : t("Save Site")}
          </button>
        </div>
      </div>
    </div>
  )
}
