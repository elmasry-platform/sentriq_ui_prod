"use client"

import { useEffect, useState } from "react"

import { Chip } from "@/components/sentriq/journey/Badges"
import { TechnicalLabel } from "@/components/sentriq/journey/TechnicalLabel"
import { Bdi } from "@/components/sentriq/journey/Bdi"
import { JourneyShell, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { EmptyState, ErrorState, LoadingState } from "@/components/sentriq/states"
import {
  JourneyApiError,
  listCompanyEntitlements,
  listCompanyExceptions,
  type ModuleEntitlement,
  type SuperadminException,
} from "@/lib/sentriq/journey/api"
import { useJourneyT } from "@/lib/sentriq/journey/i18n"
import { useJourneyHead, useJourneyLang } from "@/lib/sentriq/journey/i18n"

/**
 * S08 — Module Availability.
 *
 * Read-only in the company workspace by design: only the platform personas
 * change an entitlement, so this screen shows what the company has, for how
 * long, and which targeted exceptions exist. A planned module renders as a
 * roadmap row with no controls, and an expired one renders distinctly.
 */
export default function CompanyEntitlementsPage() {
  return (
    <JourneyShell
      title="Module Availability & Entitlements"
      subtitle="Company-level module availability grants versus targeted Superadmin exceptions configured by the Platform Owner."
    >
      {(ctx) => <EntitlementsScreen ctx={ctx} />}
    </JourneyShell>
  )
}

function EntitlementsScreen({ ctx }: { ctx: JourneyContext }) {
  const t = useJourneyT()
  const lang = useJourneyLang()
  const head = useJourneyHead()
  const [entitlements, setEntitlements] = useState<ModuleEntitlement[]>([])
  const [exceptions, setExceptions] = useState<SuperadminException[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!ctx.tenant) {
      setLoading(false)
      return
    }
    let active = true
    setLoading(true)
    setError(null)
    Promise.all([
      listCompanyEntitlements({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id }),
      listCompanyExceptions({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id }),
    ])
      .then(([modules, exclusions]) => {
        if (!active) return
        setEntitlements(modules.items ?? [])
        setExceptions(exclusions.items ?? [])
      })
      .catch((cause) => {
        if (!active) return
        setError(cause instanceof JourneyApiError ? cause.message : "entitlements_unavailable")
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [ctx.accessToken, ctx.tenant, ctx.reload])

  if (loading) return <LoadingState label={t("Loading")} />
  if (error) return <ErrorState title={t("Module availability could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} />

  return (
    <div className="space-y-4">
      <section className="rounded-[6px] border border-[var(--sq-border)] bg-[var(--sq-surface-subtle)] p-3">
        <p className="text-xs font-semibold text-[var(--sq-ink-800)]">{t("Company Grants vs. Targeted Superadmin Exceptions")}</p>
        <p className="mt-1 text-xs text-[var(--sq-ink-600)]">
          {t("Modules are granted at the company tenant boundary with a configurable duration (default 365 days / 1 year). Platform Owners can modify grant runtime durations or add targeted Superadmin exceptions in Platform Administration.")}
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold text-[var(--sq-ink-950)]">{t("Company-Level Module Availability")}</h2>
        {entitlements.length === 0 ? (
          <EmptyState title={t("No module is granted to this company")} hint={t("The platform team grants modules from Platform Administration.")} />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {entitlements.map((module) => (
              <article key={module.id} className="sq-panel p-3">
                <header className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[var(--sq-ink-950)]"><TechnicalLabel name={module.name} nameAr={module.nameAr} fallbackKey={module.moduleKey} secondary={false} /></h3>
                  <Chip>{t(module.state === "enabled" ? "Enabled" : module.state === "planned" ? "Planned" : "Disabled")}</Chip>
                </header>
                <dl className="mt-2 space-y-1 text-xs text-[var(--sq-ink-600)]">
                  <div className="flex items-center gap-1">
                    <dt>{t("Duration:")}</dt>
                    <dd className="sq-tabular">
                      {module.durationDays} {t("days")}
                    </dd>
                  </div>
                  <div className="flex items-center gap-1">
                    <dt>{t("Expires:")}</dt>
                    <dd>{module.expiresDate ? <Bdi>{module.expiresDate}</Bdi> : "—"}</dd>
                  </div>
                </dl>
                {module.state === "planned" ? (
                  <p className="mt-2 rounded-[4px] border border-dashed border-[var(--sq-border-strong)] p-1.5 text-[11px] text-[var(--sq-ink-600)]">
                    {t("Scheduled roadmap phase — not active")}
                  </p>
                ) : null}
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="sq-panel overflow-hidden">
        <h2 className="border-b border-[var(--sq-border)] px-4 py-2.5 text-sm font-semibold text-[var(--sq-ink-950)]">
          {t("Targeted Superadmin Exceptions")}
        </h2>
        {exceptions.length === 0 ? (
          <p className="px-4 py-4 text-xs text-[var(--sq-ink-600)]">
            {t("No targeted Superadmin exceptions configured for this company.")}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-[var(--sq-surface-subtle)] text-[11px] uppercase tracking-wide text-[var(--sq-ink-600)]">
                  {head(["Beneficiary:", "Capability", "Rationale", "Expires:", "Configured by:", "Status"]).map((label) => (
                    <th key={label} className="px-4 py-2 text-start font-semibold">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sq-border-subtle)]">
                {exceptions.map((exception) => (
                  <tr key={exception.id}>
                    <td className="px-4 py-2">{exception.targetPersonName}</td>
                    <td className="px-4 py-2">{exception.capabilityName}</td>
                    <td className="px-4 py-2 text-xs text-[var(--sq-ink-600)]">{exception.rationale}</td>
                    <td className="px-4 py-2">
                      <Bdi>{exception.expiresDate}</Bdi>
                    </td>
                    <td className="px-4 py-2">{exception.configuredBy}</td>
                    <td className="px-4 py-2">
                      <Chip>{t(exception.active ? "Active" : "Expired")}</Chip>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
