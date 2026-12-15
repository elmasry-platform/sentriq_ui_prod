"use client"

import { Suspense, useEffect, useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
import { Plus } from "lucide-react"

import { Chip, StatusBadge } from "@/components/sentriq/journey/Badges"
import { Bdi } from "@/components/sentriq/journey/Bdi"
import { JourneyShell, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { EmptyState, ErrorState, LoadingState } from "@/components/sentriq/states"
import {
  addSupervisorNote,
  JourneyApiError,
  listEngagements,
  listOrgUnits,
  listPeople,
  listSites,
  listSupervisorNotes,
  saveEngagement,
  type Engagement,
  type OrgUnit,
  type Person,
  type Site,
} from "@/lib/sentriq/journey/api"
import { useJourneyT } from "@/lib/sentriq/journey/i18n"

/**
 * S06 — Worker engagements and supervisor coverage.
 *
 * The engagement rules are locked: six types, contractor company required for a
 * contractor worker and forced null for every other type, at most one primary
 * engagement per person, site and org unit required, and the org unit must belong
 * to the company. A supervisor may read the engagement and append notes, never
 * change employment structure.
 */
export default function EngagementsPage() {
  return (
    <Suspense fallback={null}>
      <JourneyShell title="Worker Engagements & Supervisor Coverage" subtitle="Six engagement types, one primary engagement per worker, and a supervisor who reads and notes but never restructures.">
        {(ctx) => <EngagementsScreen ctx={ctx} />}
      </JourneyShell>
    </Suspense>
  )
}

const TYPES = ["direct_employee", "contractor_worker", "temporary_worker", "consultant", "intern", "seconded"] as const

function EngagementsScreen({ ctx }: { ctx: JourneyContext }) {
  const t = useJourneyT()
  const search = useSearchParams()
  const filter = search?.get("filter") ?? ""
  const [rows, setRows] = useState<Engagement[]>([])
  const [people, setPeople] = useState<Person[]>([])
  const [sites, setSites] = useState<Site[]>([])
  const [units, setUnits] = useState<OrgUnit[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<Engagement | "new" | null>(null)
  const [notesFor, setNotesFor] = useState<Engagement | null>(null)
  const canManage = ctx.allows("manageStructure")

  useEffect(() => {
    if (!ctx.tenant) {
      setLoading(false)
      return
    }
    let active = true
    setLoading(true)
    Promise.all([
      listEngagements({
        accessToken: ctx.accessToken,
        tenantId: ctx.tenant.id,
        query: {
          limit: 100,
          remediation: filter === "missing_contractor" || filter === "missing_supervisor" ? filter : undefined,
        },
      }),
      listPeople({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id, query: { limit: 100 } }),
      listSites({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id, query: { limit: 100 } }),
      listOrgUnits({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id, query: { limit: 100 } }),
    ])
      .then(([engagementPage, peoplePage, sitePage, unitPage]) => {
        if (!active) return
        setRows(engagementPage.items ?? [])
        setPeople(peoplePage.items ?? [])
        setSites(sitePage.items ?? [])
        setUnits(unitPage.items ?? [])
      })
      .catch((cause) => {
        if (!active) return
        setError(cause instanceof JourneyApiError ? cause.message : "engagements_unavailable")
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [ctx.accessToken, ctx.tenant, filter, ctx.reload])

  const unitNames = useMemo(() => new Map(units.map((unit) => [unit.id, unit.name])), [units])

  if (loading) return <LoadingState label={t("Loading")} />
  if (error) return <ErrorState title={t("The engagements register could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} />

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <a href="/company/engagements" className={`rounded-[4px] border px-2 py-1 text-xs font-semibold ${!filter ? "border-[var(--sq-blue-600)] bg-[var(--sq-blue-50)] text-[var(--sq-blue-700)]" : "border-[var(--sq-border)]"}`}>
            {t("All engagements")}
          </a>
          <a
            href="/company/engagements?filter=missing_contractor"
            className={`rounded-[4px] border px-2 py-1 text-xs font-semibold ${filter === "missing_contractor" ? "border-[var(--sq-critical-border)] bg-[var(--sq-critical-bg)] text-[var(--sq-critical-ink)]" : "border-[var(--sq-border)]"}`}
          >
            {t("Missing contractor company")}
          </a>
          <a
            href="/company/engagements?filter=missing_supervisor"
            className={`rounded-[4px] border px-2 py-1 text-xs font-semibold ${filter === "missing_supervisor" ? "border-[var(--sq-warning-border)] bg-[var(--sq-warning-bg)] text-[var(--sq-warning-ink)]" : "border-[var(--sq-border)]"}`}
          >
            {t("Missing internal supervisor")}
          </a>
        </div>
        {canManage ? (
          <button type="button" className="sq-btn-primary" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t("Add engagement")}
          </button>
        ) : (
          <span className="text-xs text-[var(--sq-ink-600)]">{t("Your access envelope is read-only for structure.")}</span>
        )}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title={t("No engagement matches this filter")}
          hint={filter ? t("The remediation filter is on. Clear it to see every engagement.") : t("Add the first engagement to start tracking supervisor coverage.")}
          action={
            filter ? (
              <a className="sq-btn-secondary" href="/company/engagements">
                {t("All engagements")}
              </a>
            ) : undefined
          }
        />
      ) : (
        <section className="sq-panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-[var(--sq-surface-subtle)] text-[11px] uppercase tracking-wide text-[var(--sq-ink-600)]">
                  <th className="px-4 py-2 text-start font-semibold">{t("Person")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Engagement Type & Contractor")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Site & Org Unit")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Internal Supervisor")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Dates")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sq-border-subtle)]">
                {rows.map((engagement) => (
                  <tr key={engagement.id}>
                    <td className="px-4 py-2">
                      <p className="font-medium">{engagement.personName ?? "—"}</p>
                      <p className="flex items-center gap-1.5 text-[11px] text-[var(--sq-ink-600)]">
                        <StatusBadge status={engagement.status} />
                        {engagement.isPrimary ? <Chip>{t("Primary")}</Chip> : null}
                      </p>
                    </td>
                    <td className="px-4 py-2">
                      <p className="text-xs">{engagement.type.replaceAll("_", " ")}</p>
                      {engagement.type === "contractor_worker" ? (
                        <p className="text-[11px] text-[var(--sq-ink-600)]">{engagement.contractorCompany ?? t("Missing contractor company")}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-2">
                      <p className="text-xs">{engagement.siteName ?? "—"}</p>
                      <p className="text-[11px] text-[var(--sq-ink-600)]">{engagement.orgUnitName ?? unitNames.get(engagement.orgUnitId) ?? "—"}</p>
                    </td>
                    <td className="px-4 py-2">
                      {engagement.internalSupervisorId ? (
                        <span className="text-xs">{engagement.supervisorName ?? "—"}</span>
                      ) : engagement.requiresInternalSupervisor ? (
                        <span className="text-[11px] font-semibold text-[var(--sq-warning-ink)]">{t("Missing internal supervisor")}</span>
                      ) : (
                        <span className="text-[11px] text-[var(--sq-ink-500)]">—</span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-[11px] text-[var(--sq-ink-600)]">
                      <Bdi>{engagement.startDate}</Bdi>
                      {engagement.endDate ? (
                        <>
                          <br />
                          <Bdi>{engagement.endDate}</Bdi>
                        </>
                      ) : null}
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {canManage ? (
                          <button type="button" className="text-xs font-semibold text-[var(--sq-blue-700)] hover:underline" onClick={() => setEditing(engagement)}>
                            {t("Edit")}
                          </button>
                        ) : null}
                        <button type="button" className="text-xs font-semibold text-[var(--sq-blue-700)] hover:underline" onClick={() => setNotesFor(engagement)}>
                          {t("Supervisor notes")}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {editing ? (
        <EngagementDialog
          ctx={ctx}
          engagement={editing === "new" ? null : editing}
          people={people}
          sites={sites}
          units={units}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {notesFor ? <NotesDrawer ctx={ctx} engagement={notesFor} onClose={() => setNotesFor(null)} /> : null}
    </div>
  )
}

function EngagementDialog({
  ctx,
  engagement,
  people,
  sites,
  units,
  onClose,
}: {
  ctx: JourneyContext
  engagement: Engagement | null
  people: Person[]
  sites: Site[]
  units: OrgUnit[]
  onClose: () => void
}) {
  const t = useJourneyT()
  const [personId, setPersonId] = useState(engagement?.personId ?? "")
  const [type, setType] = useState(engagement?.type ?? "direct_employee")
  const [contractorCompany, setContractorCompany] = useState(engagement?.contractorCompany ?? "")
  const [siteId, setSiteId] = useState(engagement?.siteId ?? "")
  const [orgUnitId, setOrgUnitId] = useState(engagement?.orgUnitId ?? "")
  const [supervisorId, setSupervisorId] = useState(engagement?.internalSupervisorId ?? "")
  const [requiresSupervisor, setRequiresSupervisor] = useState(engagement?.requiresInternalSupervisor ?? false)
  const [isPrimary, setIsPrimary] = useState(engagement?.isPrimary ?? false)
  const [startDate, setStartDate] = useState(engagement?.startDate ?? "")
  const [endDate, setEndDate] = useState(engagement?.endDate ?? "")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [onClose])

  const contractorRequired = type === "contractor_worker"

  async function submit() {
    if (!personId || !siteId || !orgUnitId) {
      setError(t("Worker, site and organizational unit are all required."))
      return
    }
    if (contractorRequired && !contractorCompany.trim()) {
      setError(t("A contractor worker must name the contractor company."))
      return
    }
    setSaving(true)
    setError(null)
    try {
      await saveEngagement(
        { accessToken: ctx.accessToken, tenantId: ctx.tenant?.id },
        {
          personId,
          type,
          isPrimary,
          siteId,
          orgUnitId,
          // Forced null for every non-contractor type, so a stale value can never linger.
          contractorCompany: contractorRequired ? contractorCompany.trim() : null,
          requiresInternalSupervisor: requiresSupervisor,
          internalSupervisorId: supervisorId || null,
          startDate,
          endDate: endDate || null,
        },
        engagement?.id,
      )
      ctx.reload()
      onClose()
    } catch (cause) {
      if (cause instanceof JourneyApiError && cause.code === "multiple_primary_engagements") {
        setError(t("This worker already has a primary engagement. Setting this one clears the previous primary."))
      } else if (cause instanceof JourneyApiError && cause.code === "org_unit_site_mismatch") {
        setError(t("That organizational unit is not linked to the chosen site."))
      } else {
        setError(cause instanceof JourneyApiError ? cause.message : t("The engagement could not be saved."))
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
        aria-labelledby="engagement-title"
        className="w-full max-w-2xl rounded-[8px] border border-[var(--sq-border)] bg-white p-4 shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="engagement-title" className="text-base font-semibold text-[var(--sq-ink-950)]">
          {engagement ? t("Edit engagement") : t("Add engagement")}
        </h2>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Worker / Person")} *
            <select className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" value={personId} onChange={(event) => setPersonId(event.target.value)}>
              <option value="">{t("Select a person")}</option>
              {people.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Engagement Type")} *
            <select className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" value={type} onChange={(event) => setType(event.target.value)}>
              {TYPES.map((value) => (
                <option key={value} value={value}>
                  {value.replaceAll("_", " ")}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Contractor Company")} {contractorRequired ? "*" : ""}
            <input
              className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
              value={contractorCompany}
              onChange={(event) => setContractorCompany(event.target.value)}
              disabled={!contractorRequired}
              placeholder={contractorRequired ? "" : t("Not applicable for this type")}
            />
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Site")} *
            <select className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" value={siteId} onChange={(event) => setSiteId(event.target.value)}>
              <option value="">{t("Select a site")}</option>
              {sites.map((site) => (
                <option key={site.id} value={site.id}>
                  {site.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Organizational Unit")} *
            <select className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" value={orgUnitId} onChange={(event) => setOrgUnitId(event.target.value)}>
              <option value="">{t("Select a unit")}</option>
              {units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Internal Supervisor")}
            <select className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" value={supervisorId} onChange={(event) => setSupervisorId(event.target.value)}>
              <option value="">{t("None linked")}</option>
              {people.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Start Date")}
            <input type="date" dir="ltr" className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("End Date")}
            <input type="date" dir="ltr" className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
          </label>
        </div>

        <div className="mt-3 space-y-1.5">
          <label className="flex items-center gap-2 text-xs text-[var(--sq-ink-800)]">
            <input type="checkbox" checked={requiresSupervisor} onChange={(event) => setRequiresSupervisor(event.target.checked)} />
            {t("Requires an internal supervisor")}
          </label>
          <label className="flex items-center gap-2 text-xs text-[var(--sq-ink-800)]">
            <input type="checkbox" checked={isPrimary} onChange={(event) => setIsPrimary(event.target.checked)} />
            {t("Designate as Primary Engagement (optional — automatically clears any previous Primary on this worker)")}
          </label>
        </div>

        {error ? <p className="mt-2 text-xs text-[var(--sq-critical-ink)]">{error}</p> : null}

        <div className="mt-4 flex items-center justify-end gap-2">
          <button type="button" className="sq-btn-secondary" onClick={onClose}>
            {t("Cancel")}
          </button>
          <button type="button" className="sq-btn-primary" onClick={submit} disabled={saving}>
            {saving ? t("Saving") : t("Save engagement")}
          </button>
        </div>
      </div>
    </div>
  )
}

function NotesDrawer({ ctx, engagement, onClose }: { ctx: JourneyContext; engagement: Engagement; onClose: () => void }) {
  const t = useJourneyT()
  const [notes, setNotes] = useState<Array<{ id: string; authorName: string; createdAt: string; text: string }>>([])
  const [text, setText] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    listSupervisorNotes(engagement.id, { accessToken: ctx.accessToken, tenantId: ctx.tenant?.id })
      .then((page) => active && setNotes(page.items ?? []))
      .catch(() => active && setNotes([]))
    return () => {
      active = false
    }
  }, [ctx.accessToken, ctx.tenant, engagement.id])

  return (
    <div className="fixed inset-0 z-40 bg-black/30" role="presentation" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={t("Supervisor notes")}
        className="ms-auto flex h-full w-full max-w-sm flex-col bg-white p-4 shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[var(--sq-ink-950)]">{t("Supervisor notes")}</h2>
            <p className="text-xs text-[var(--sq-ink-600)]">{engagement.personName ?? "—"}</p>
          </div>
          <button type="button" className="sq-btn-secondary" onClick={onClose}>
            {t("Close")}
          </button>
        </div>

        <ul className="mt-3 flex-1 space-y-2 overflow-y-auto">
          {notes.map((note) => (
            <li key={note.id} className="rounded-[5px] border border-[var(--sq-border)] p-2">
              <p className="text-xs text-[var(--sq-ink-900)]">{note.text}</p>
              <p className="mt-0.5 text-[10px] text-[var(--sq-ink-600)]">
                {note.authorName} · <Bdi>{note.createdAt}</Bdi>
              </p>
            </li>
          ))}
          {notes.length === 0 ? <li className="text-xs text-[var(--sq-ink-600)]">{t("No supervisor note yet.")}</li> : null}
        </ul>

        <div className="mt-2">
          <textarea
            className="w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
            rows={2}
            placeholder={t("Append Supervisor Note (notes_only write)")}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          {error ? <p className="mt-1 text-xs text-[var(--sq-critical-ink)]">{error}</p> : null}
          <button
            type="button"
            className="sq-btn-primary mt-2 w-full"
            disabled={saving || text.trim() === ""}
            onClick={async () => {
              setSaving(true)
              setError(null)
              try {
                const created = await addSupervisorNote(engagement.id, { accessToken: ctx.accessToken, tenantId: ctx.tenant?.id }, text.trim())
                setNotes((current) => [...current, created])
                setText("")
              } catch (cause) {
                setError(cause instanceof JourneyApiError ? cause.message : t("The note could not be saved."))
              } finally {
                setSaving(false)
              }
            }}
          >
            {saving ? t("Saving") : t("Append Supervisor Note (notes_only write)")}
          </button>
        </div>
      </aside>
    </div>
  )
}
