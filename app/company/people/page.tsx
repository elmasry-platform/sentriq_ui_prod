"use client"

import { useEffect, useState } from "react"
import { Plus } from "lucide-react"

import { StatusBadge } from "@/components/sentriq/journey/Badges"
import { Bdi } from "@/components/sentriq/journey/Bdi"
import { JourneyShell, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { EmptyState, ErrorState, LoadingState } from "@/components/sentriq/states"
import { addPerson, JourneyApiError, listPeople, listSites, setPersonStatus, type Person, type Site } from "@/lib/sentriq/journey/api"
import { useJourneyT } from "@/lib/sentriq/journey/i18n"

/**
 * S05 — Workforce directory (HSE-minimal scope).
 *
 * Adding a person is open to company workspace personas; activating or
 * suspending needs the lifecycle capability, and a persona without it sees the
 * restriction notice instead of a disabled control with no explanation.
 */
export default function PeoplePage() {
  return (
    <JourneyShell title="Workforce Directory (HSE Minimal Scope)" subtitle="The people who can hold an engagement, an inspection or a corrective action.">
      {(ctx) => <PeopleScreen ctx={ctx} />}
    </JourneyShell>
  )
}

function PeopleScreen({ ctx }: { ctx: JourneyContext }) {
  const t = useJourneyT()
  const [people, setPeople] = useState<Person[]>([])
  const [sites, setSites] = useState<Site[]>([])
  const [query, setQuery] = useState("")
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [selected, setSelected] = useState<Person | null>(null)
  const canLifecycle = ctx.allows("manageUserLifecycle")

  useEffect(() => {
    if (!ctx.tenant) {
      setLoading(false)
      return
    }
    let active = true
    setLoading(true)
    Promise.all([
      listPeople({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id, query: { q: query.trim() || undefined, limit: 100 } }),
      listSites({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id, query: { limit: 100 } }),
    ])
      .then(([peoplePage, sitePage]) => {
        if (!active) return
        setPeople(peoplePage.items ?? [])
        setSites(sitePage.items ?? [])
      })
      .catch((cause) => {
        if (!active) return
        setError(cause instanceof JourneyApiError ? cause.message : "people_unavailable")
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [ctx.accessToken, ctx.tenant, query, ctx.reload])

  if (loading) return <LoadingState label={t("Loading")} />
  if (error) return <ErrorState title={t("The workforce directory could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} />

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <input
          type="search"
          className="w-64 rounded-[5px] border border-[var(--sq-border-strong)] bg-white px-2 py-1.5 text-sm"
          placeholder={t("Search people...")}
          aria-label={t("Search people...")}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <div className="flex items-center gap-2">
          {!canLifecycle ? (
            <span className="text-[11px] text-[var(--sq-ink-600)]">{t("Your access envelope does not allow activating or suspending users.")}</span>
          ) : null}
          <button type="button" className="sq-btn-primary" onClick={() => setDialogOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t("Add Person")}
          </button>
        </div>
      </div>

      {people.length === 0 ? (
        <EmptyState title={t("No people match this search")} hint={t("Add the first person, or clear the search.")} />
      ) : (
        <section className="sq-panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-[var(--sq-surface-subtle)] text-[11px] uppercase tracking-wide text-[var(--sq-ink-600)]">
                  <th className="px-4 py-2 text-start font-semibold">{t("Person")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Company Role")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Engagements")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Primary Site")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Status")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sq-border-subtle)]">
                {people.map((person) => (
                  <tr key={person.id} className={person.status === "suspended" ? "opacity-60" : undefined}>
                    <td className="px-4 py-2">
                      <button type="button" className="text-start font-medium text-[var(--sq-blue-700)] hover:underline" onClick={() => setSelected(person)}>
                        {person.name}
                      </button>
                      <p className="text-[11px] text-[var(--sq-ink-600)]">
                        <Bdi>{person.email}</Bdi>
                      </p>
                    </td>
                    <td className="px-4 py-2 text-xs">{person.membershipRole.replaceAll("_", " ")}</td>
                    <td className="px-4 py-2 sq-tabular">{person.engagementCount ?? "—"}</td>
                    <td className="px-4 py-2">{person.primarySiteName ?? "—"}</td>
                    <td className="px-4 py-2">
                      <StatusBadge status={person.status} />
                    </td>
                    <td className="px-4 py-2">
                      {canLifecycle ? (
                        <button
                          type="button"
                          className="text-xs font-semibold text-[var(--sq-blue-700)] hover:underline"
                          onClick={async () => {
                            try {
                              await setPersonStatus(person.id, { accessToken: ctx.accessToken, tenantId: ctx.tenant?.id }, person.status === "active" ? "suspended" : "active")
                              ctx.reload()
                            } catch (cause) {
                              setError(cause instanceof JourneyApiError ? cause.message : "status_failed")
                            }
                          }}
                        >
                          {person.status === "active" ? t("Suspend") : t("Activate")}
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

      {selected ? <ProfileDrawer ctx={ctx} person={selected} onClose={() => setSelected(null)} /> : null}
      {dialogOpen ? <AddPersonDialog ctx={ctx} sites={sites} onClose={() => setDialogOpen(false)} /> : null}
    </div>
  )
}

function ProfileDrawer({ ctx, person, onClose }: { ctx: JourneyContext; person: Person; onClose: () => void }) {
  const t = useJourneyT()
  return (
    <div className="fixed inset-0 z-40 bg-black/30" role="presentation" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={person.name}
        className="ms-auto h-full w-full max-w-sm overflow-y-auto bg-white p-4 shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[var(--sq-ink-950)]">{person.name}</h2>
            <p className="text-xs text-[var(--sq-ink-600)]">
              <Bdi>{person.email}</Bdi>
            </p>
          </div>
          <button type="button" className="sq-btn-secondary" onClick={onClose}>
            {t("Close")}
          </button>
        </div>
        <dl className="mt-3 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[var(--sq-ink-600)]">{t("Company Role")}</dt>
            <dd>{person.membershipRole.replaceAll("_", " ")}</dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[var(--sq-ink-600)]">{t("Job Title")}</dt>
            <dd>{person.jobTitle ?? "—"}</dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[var(--sq-ink-600)]">{t("Primary Site")}</dt>
            <dd>{person.primarySiteName ?? "—"}</dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[var(--sq-ink-600)]">{t("Status")}</dt>
            <dd>
              <StatusBadge status={person.status} />
            </dd>
          </div>
        </dl>
        <p className="mt-3 text-[11px] text-[var(--sq-ink-600)]">
          {t("Engagements are managed on the Engagements screen, where contractor and supervisor rules apply.")}
        </p>
        <button type="button" className="sq-btn-secondary mt-3 w-full" onClick={onClose}>
          {t("Close")}
        </button>
        <span className="sr-only">{ctx.email}</span>
      </aside>
    </div>
  )
}

function AddPersonDialog({ ctx, sites, onClose }: { ctx: JourneyContext; sites: Site[]; onClose: () => void }) {
  const t = useJourneyT()
  const [name, setName] = useState("")
  const [nameAr, setNameAr] = useState("")
  const [email, setEmail] = useState("")
  const [jobTitle, setJobTitle] = useState("")
  const [role, setRole] = useState("inspector")
  const [siteId, setSiteId] = useState("")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" role="presentation" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="person-title"
        className="w-full max-w-lg rounded-[8px] border border-[var(--sq-border)] bg-white p-4 shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="person-title" className="text-base font-semibold text-[var(--sq-ink-950)]">
          {t("Add Person")}
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Full Name (English)")} *
            <input className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Full Name (Arabic)")}
            <input dir="rtl" className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" value={nameAr} onChange={(event) => setNameAr(event.target.value)} />
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)] sm:col-span-2">
            {t("Email Address")} *
            <input
              type="email"
              dir="ltr"
              className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Job Title")}
            <input className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" value={jobTitle} onChange={(event) => setJobTitle(event.target.value)} />
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Membership Role")}
            <select className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" value={role} onChange={(event) => setRole(event.target.value)}>
              {["company_admin", "hse_reviewer", "supervisor", "inspector", "worker"].map((option) => (
                <option key={option} value={option}>
                  {option.replaceAll("_", " ")}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)] sm:col-span-2">
            {t("Primary Site")}
            <select className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" value={siteId} onChange={(event) => setSiteId(event.target.value)}>
              <option value="">{t("None linked")}</option>
              {sites.map((site) => (
                <option key={site.id} value={site.id}>
                  {site.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {error ? <p className="mt-2 text-xs text-[var(--sq-critical-ink)]">{error}</p> : null}

        <div className="mt-4 flex items-center justify-end gap-2">
          <button type="button" className="sq-btn-secondary" onClick={onClose}>
            {t("Cancel")}
          </button>
          <button
            type="button"
            className="sq-btn-primary"
            disabled={saving}
            onClick={async () => {
              if (!name.trim() || !email.trim()) {
                setError(t("Full Name (English) and Email Address are required."))
                return
              }
              setSaving(true)
              setError(null)
              try {
                await addPerson({ accessToken: ctx.accessToken, tenantId: ctx.tenant?.id }, {
                  name: name.trim(),
                  nameAr: nameAr.trim() || undefined,
                  email: email.trim(),
                  jobTitle: jobTitle.trim() || null,
                  membershipRole: role,
                  primarySiteId: siteId || null,
                })
                ctx.reload()
                onClose()
              } catch (cause) {
                if (cause instanceof JourneyApiError && cause.code === "email_exists") setError(t("That email is already in this company."))
                else setError(cause instanceof JourneyApiError ? cause.message : t("The person could not be added."))
              } finally {
                setSaving(false)
              }
            }}
          >
            {saving ? t("Saving") : t("Add Person")}
          </button>
        </div>
      </div>
    </div>
  )
}
