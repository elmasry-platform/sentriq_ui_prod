"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { AlertTriangle, ArrowRight, CheckCircle2, Clock, Plus } from "lucide-react"

import { Chip } from "@/components/sentriq/journey/Badges"
import { Bdi, Code } from "@/components/sentriq/journey/Bdi"
import { TechnicalLabel } from "@/components/sentriq/journey/TechnicalLabel"
import { JourneyShell, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { EmptyState, ErrorState, LoadingState } from "@/components/sentriq/states"
import { createInvitation, JourneyApiError, type CompanyHomeDashboard } from "@/lib/sentriq/journey/api"
import { cachedCompanyHomeDashboard } from "@/lib/sentriq/journey/dashboard-cache"
import { useJourneyT } from "@/lib/sentriq/journey/i18n"
import { useJourneyHead, useJourneyLang } from "@/lib/sentriq/journey/i18n"

/**
 * S02 — Company Home (anchor screen 1).
 *
 * A corporate control surface, not an HSE dashboard: setup readiness, structure
 * coverage, workspace posture and administration activity. Every number comes
 * from GET /v1/dashboard/company-home, computed server-side from the same rows
 * the registers read, so the client never recomputes a KPI from a page of data.
 */
/** What each readiness step counts, so its figure reads as a sentence rather than a bare number. */
const STEP_UNIT: Readonly<Record<string, { en: [string, string]; ar: [string, string, string, string] }>> = {
  sites: { en: ["site", "sites"], ar: ["موقع", "موقعين", "مواقع", "موقعاً"] },
  "org-units": { en: ["organizational unit", "organizational units"], ar: ["وحدة تنظيمية", "وحدتين تنظيميتين", "وحدات تنظيمية", "وحدة تنظيمية"] },
  people: { en: ["person", "people"], ar: ["فرد", "فردين", "أفراد", "فرداً"] },
  engagements: { en: ["engagement", "engagements"], ar: ["ارتباط", "ارتباطين", "ارتباطات", "ارتباطاً"] },
  forms: { en: ["form", "forms"], ar: ["نموذج", "نموذجين", "نماذج", "نموذجاً"] },
  access: { en: ["rule", "rules"], ar: ["قاعدة", "قاعدتين", "قواعد", "قاعدة"] },
}

/** Arabic counts in four shapes (one, two, a few, many); English in two. */
function countLine(lang: "en" | "ar", key: string, count: number): string {
  const unit = STEP_UNIT[key]
  if (!unit) return String(count)
  if (lang === "en") return `${count} ${count === 1 ? unit.en[0] : unit.en[1]}`
  if (count === 1) return unit.ar[0]
  if (count === 2) return unit.ar[1]
  if (count >= 3 && count <= 10) return `${count} ${unit.ar[2]}`
  return `${count} ${unit.ar[3]}`
}

export default function CompanyHomePage() {
  return (
    <JourneyShell
      title="Company Home"
      subtitle="Corporate operational readiness, multi-site structure, contractor supervision coverage, and module governance."
    >
      {(ctx) => <CompanyHomeScreen ctx={ctx} />}
    </JourneyShell>
  )
}

const STEP_ICON = {
  complete: CheckCircle2,
  action_needed: AlertTriangle,
  in_progress: Clock,
} as const

function CompanyHomeScreen({ ctx }: { ctx: JourneyContext }) {
  const t = useJourneyT()
  const lang = useJourneyLang()
  const head = useJourneyHead()
  const [data, setData] = useState<CompanyHomeDashboard | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [inviteOpen, setInviteOpen] = useState(false)

  useEffect(() => {
    let active = true
    if (!ctx.tenant) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    cachedCompanyHomeDashboard({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id })
      .then((result) => {
        if (active) {
          setData(result)
          // The shell's shared company date, refreshed from the payload this screen just read.
          if (result.asOfDate) ctx.publishAsOfDate(result.asOfDate)
        }
      })
      .catch((cause) => {
        if (!active) return
        setError(cause instanceof JourneyApiError ? cause.message : "dashboard_unavailable")
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [ctx.accessToken, ctx.tenant, ctx.reload])

  if (loading) return <LoadingState label={t("Loading")} />
  if (error) return <ErrorState title={t("Company Home could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} />
  if (!data) {
    return (
      <EmptyState
        title={t("No company is active")}
        hint={t("Choose a tenant company in the top bar to see its readiness.")}
      />
    )
  }

  const { readiness, siteRollups, entitlements, activity } = data
  const totals = siteRollups.reduce(
    (acc, row) => ({
      links: acc.links + row.orgUnitLinkCount,
      people: acc.people + row.peopleCount,
      findings: acc.findings + row.openFindingsCount,
    }),
    { links: 0, people: 0, findings: 0 },
  )

  return (
    <div className="space-y-4">
      <section className="sq-panel p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[var(--sq-ink-950)]">{ctx.tenant?.name}</h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--sq-ink-600)]">
              {ctx.tenant ? <Code>{ctx.tenant.code}</Code> : null}
              <Chip>{t(ctx.tenant?.status === "active" ? "Active" : "Suspended")}</Chip>
              {data.asOfDate ? (
                <span className="flex items-center gap-1">
                  {t("Active since")} <Bdi>{data.asOfDate}</Bdi>
                </span>
              ) : null}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="sq-btn-secondary" onClick={() => setInviteOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t("Invite people")}
            </button>
            <Link className="sq-btn-primary" href="/hse/overview">
              {t("Open HSE workspace")}
            </Link>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="sq-panel p-4 lg:col-span-8">
          <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--sq-ink-950)]">{t("Setup readiness")}</h2>
            <div className="flex items-center gap-2 text-xs text-[var(--sq-ink-600)]">
              <span className="sq-tabular">
                {readiness.completedCount} / {readiness.totalCount} · {readiness.percentage}%
              </span>
              <span className="h-1.5 w-28 overflow-hidden rounded-full bg-[var(--sq-surface-subtle)]">
                <span
                  className="block h-full bg-[var(--sq-blue-600)]"
                  style={{ width: `${Math.max(0, Math.min(100, readiness.percentage))}%` }}
                />
              </span>
            </div>
          </header>
          <p className="mb-3 text-xs text-[var(--sq-ink-600)]">
            {t("Complete remaining workforce and form readiness items so every site operates with full HSE coverage.")}
          </p>
          <ol className="divide-y divide-[var(--sq-border-subtle)]">
            {readiness.steps.map((step) => {
              const Icon = STEP_ICON[step.status as keyof typeof STEP_ICON] ?? Clock
              const tone =
                step.status === "complete"
                  ? "text-[var(--sq-success-ink)]"
                  : step.status === "action_needed"
                    ? "text-[var(--sq-critical-ink)]"
                    : "text-[var(--sq-info-ink)]"
              return (
                <li key={step.key} className="flex items-start gap-3 py-2.5">
                  <span className="mt-0.5 w-6 shrink-0 sq-tabular text-xs font-semibold text-[var(--sq-ink-400)]">
                    {String(step.number).padStart(2, "0")}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[var(--sq-ink-900)]">{lang === "ar" && step.titleAr ? step.titleAr : step.titleEn}</p>
                    <p className="text-xs text-[var(--sq-ink-600)]">
                      {lang === "ar" ? (step.detailAr ?? step.detailEn ?? "") : (step.detailEn ?? "")}
                      {typeof step.count === "number" ? (
                        <span className="sq-tabular">
                          {step.detailEn || step.detailAr ? " · " : ""}
                          {countLine(lang, step.key, step.count)}
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <span className={`flex shrink-0 items-center gap-1 text-xs font-semibold ${tone}`}>
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    {t(step.status === "complete" ? "Complete" : step.status === "action_needed" ? "Action needed" : "In progress")}
                  </span>
                  {step.route ? (
                    <Link href={step.route} className="shrink-0 text-xs font-semibold text-[var(--sq-blue-700)] hover:underline">
                      {lang === "ar" ? (step.ctaAr ?? step.ctaEn ?? t("Open")) : (step.ctaEn ?? t("Open"))}
                    </Link>
                  ) : null}
                </li>
              )
            })}
          </ol>
        </section>

        <section className="sq-panel p-4 lg:col-span-4">
          <h2 className="mb-3 text-sm font-semibold text-[var(--sq-ink-950)]">{t("Enabled Workspaces")}</h2>
          <ul className="space-y-2">
            {entitlements.map((module) => (
              <li key={module.id} className="rounded-[6px] border border-[var(--sq-border)] p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium"><TechnicalLabel name={module.name} nameAr={module.nameAr} fallbackKey={module.moduleKey} secondary={false} /></p>
                  <Chip>{t(module.state === "enabled" ? "Enabled" : module.state === "planned" ? "Planned" : "Disabled")}</Chip>
                </div>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--sq-ink-600)]">
                  <span>
                    {module.durationDays} {t("days")}
                  </span>
                  {module.expiresDate ? (
                    <span className="flex items-center gap-1">
                      · {t("Expires")} <Bdi>{module.expiresDate}</Bdi>
                    </span>
                  ) : null}
                </p>
              </li>
            ))}
            {entitlements.length === 0 ? (
              <li className="text-xs text-[var(--sq-ink-600)]">{t("No module is enabled for this company.")}</li>
            ) : null}
          </ul>
          <div className="mt-3 rounded-[6px] border border-[var(--sq-border)] bg-[var(--sq-surface-subtle)] p-2.5">
            <p className="text-[11px] leading-snug text-[var(--sq-ink-600)]">
              {t("Closure reviews are assigned separately from assignees.")}
            </p>
          </div>
        </section>
      </div>

      <section className="sq-panel overflow-hidden">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sq-border)] px-4 py-3">
          <h2 className="text-sm font-semibold text-[var(--sq-ink-950)]">{t("Sites and structure")}</h2>
          <Link href="/company/sites" className="flex items-center gap-1 text-xs font-semibold text-[var(--sq-blue-700)] hover:underline">
            {t("Manage sites")}
            <ArrowRight className="sq-rtl-mirror h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </header>
        {siteRollups.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title={t("No operational sites configured yet")}
              hint={t("Add the first site to start tracking coverage.")}
              action={
                <Link className="sq-btn-primary" href="/company/sites">
                  {t("Manage sites")}
                </Link>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-[var(--sq-surface-subtle)] text-start text-[11px] uppercase tracking-wide text-[var(--sq-ink-600)]">
                  {head(["Site", "Org unit links", "People", "Supervisor coverage", "Open findings"]).map((label) => (
                    <th key={label} className="px-4 py-2 text-start font-semibold">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sq-border-subtle)]">
                {siteRollups.map((site) => (
                  <tr key={site.siteId}>
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{site.name}</span>
                        <Code>{site.code}</Code>
                      </div>
                    </td>
                    <td className="px-4 py-2 sq-tabular">{site.orgUnitLinkCount}</td>
                    <td className="px-4 py-2 sq-tabular">{site.peopleCount}</td>
                    <td className="px-4 py-2 sq-tabular">
                      {site.supervisorCoveragePct}%
                      <span className="ms-1 text-[11px] text-[var(--sq-ink-500)]">{t("Per-site engagement ratio")}</span>
                    </td>
                    <td className="px-4 py-2 sq-tabular">{site.openFindingsCount}</td>
                  </tr>
                ))}
                <tr className="bg-[var(--sq-surface-subtle)] font-semibold">
                  <td className="px-4 py-2">{t("total")}</td>
                  <td className="px-4 py-2 sq-tabular">{totals.links}</td>
                  <td className="px-4 py-2 sq-tabular">{totals.people}</td>
                  <td className="px-4 py-2 text-[var(--sq-ink-500)]">—</td>
                  <td className="px-4 py-2 sq-tabular">{totals.findings}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="sq-panel p-4">
        <header className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--sq-ink-950)]">{t("Recent activity")}</h2>
          <Link href="/hse/actions" className="text-xs font-semibold text-[var(--sq-blue-700)] hover:underline">
            {t("View actions")}
          </Link>
        </header>
        {activity.length === 0 ? (
          <p className="text-xs text-[var(--sq-ink-600)]">
            {t("Nothing has happened in this company yet. Setup work will appear here as it is recorded.")}
          </p>
        ) : (
          <ul className="space-y-2.5">
            {activity.map((entry) => (
              <li key={entry.id} className="flex items-start gap-2.5">
                {entry.actorInitials ? (
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[var(--sq-surface-subtle)] text-[10px] font-bold text-[var(--sq-ink-700)]" title={entry.actorName ?? undefined}>
                    {entry.actorInitials}
                  </span>
                ) : null}
                <div className="min-w-0 flex-1">
                  <p className="text-sm">{lang === "ar" && entry.summaryAr ? entry.summaryAr : entry.summaryEn}</p>
                  <p className="text-[11px] text-[var(--sq-ink-600)]">
                    <Bdi>{entry.timestamp}</Bdi>
                  </p>
                </div>
                {entry.targetRoute ? (
                  <Link href={entry.targetRoute} className="shrink-0 text-xs font-semibold text-[var(--sq-blue-700)] hover:underline">
                    {t("Open")}
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      {inviteOpen ? <InviteMemberDialog ctx={ctx} onClose={() => setInviteOpen(false)} /> : null}
    </div>
  )
}

/**
 * Invite member (S02). The prototype labels the invite simulated; here the call
 * is the real POST /v1/company-invitations, and the dialog says plainly that no
 * email is sent while the backend has no delivery (GAPS B2.14).
 */
function InviteMemberDialog({ ctx, onClose }: { ctx: JourneyContext; onClose: () => void }) {
  const t = useJourneyT()
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [role, setRole] = useState("inspector")
  const [siteId, setSiteId] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const canInvite = ctx.allows("manageCompanyAccess")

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
        aria-labelledby="invite-title"
        className="w-full max-w-md rounded-[8px] border border-[var(--sq-border)] bg-white p-4 shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="invite-title" className="text-base font-semibold text-[var(--sq-ink-950)]">
          {t("Invite Company Member (Simulated)")}
        </h2>
        <p className="mt-1 text-xs text-[var(--sq-ink-600)]">
          {t("No email is sent in this phase: the invitation is recorded and can be accepted from the invitations list.")}
        </p>

        {!canInvite ? (
          <p className="mt-3 rounded-[6px] border border-[var(--sq-critical-border)] bg-[var(--sq-critical-bg)] p-2 text-xs text-[var(--sq-critical-ink)]">
            {t("Your access envelope does not allow issuing invitations.")}
          </p>
        ) : null}

        <form
          className="mt-3 space-y-3"
          onSubmit={async (event) => {
            event.preventDefault()
            setError(null)
            if (!name.trim() || !email.trim()) {
              setError(t("Full Name and Corporate Email are required."))
              return
            }
            setSaving(true)
            try {
              await createInvitation({ accessToken: ctx.accessToken, tenantId: ctx.tenant?.id }, {
                recipientName: name.trim(),
                email: email.trim(),
                roleLabel: role,
                siteScope: siteId || null,
              })
              ctx.reload()
              onClose()
            } catch (cause) {
              setError(cause instanceof JourneyApiError ? cause.message : t("The invitation could not be recorded."))
            } finally {
              setSaving(false)
            }
          }}
        >
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Full Name")}
            <input
              className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t("e.g. Kareem Mansour")}
              required
            />
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Corporate Email")}
            <input
              type="email"
              dir="ltr"
              className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Role Assignment")}
            <select
              className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
              value={role}
              onChange={(event) => setRole(event.target.value)}
            >
              {["company_admin", "hse_reviewer", "supervisor", "inspector", "worker"].map((option) => (
                <option key={option} value={option}>
                  {option.replaceAll("_", " ")}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Primary Site Scope")}
            <input
              className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
              value={siteId}
              onChange={(event) => setSiteId(event.target.value)}
              placeholder={t("Optional site")}
            />
          </label>

          {error ? <p className="text-xs text-[var(--sq-critical-ink)]">{error}</p> : null}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button type="button" className="sq-btn-secondary" onClick={onClose}>
              {t("Cancel")}
            </button>
            <button type="submit" className="sq-btn-primary" disabled={saving || !canInvite}>
              {saving ? t("Saving") : t("Record Simulated Invitation")}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
