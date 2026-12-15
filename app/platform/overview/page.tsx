"use client"

import Link from "next/link"
import { useEffect, useState } from "react"

import { Chip } from "@/components/sentriq/journey/Badges"
import { JourneyShell, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { ErrorState, LoadingState } from "@/components/sentriq/states"
import { JourneyApiError, listPlatformCompanies, listPlatformInvitations, listPlatformOperators } from "@/lib/sentriq/journey/api"
import { useJourneyT } from "@/lib/sentriq/journey/i18n"
import { useJourneyErrorText } from "@/lib/sentriq/journey/errors"

/**
 * S25 — Platform overview.
 *
 * The SaaS control plane summary: the tenant portfolio, how many modules are
 * granted, pending platform invitations and operators. Navigation only: this
 * screen administers nothing itself.
 */
export default function PlatformOverviewPage() {
  return (
    <JourneyShell
      title="Platform Overview"
      subtitle="Administer tenant organizations, module availability durations, Superadmin invitations, and platform operators separately from tenant HSE data."
    >
      {(ctx) => <OverviewScreen ctx={ctx} />}
    </JourneyShell>
  )
}

function OverviewScreen({ ctx }: { ctx: JourneyContext }) {
  const t = useJourneyT()
  const describeError = useJourneyErrorText()
  const [counts, setCounts] = useState<{ companies: number; active: number; pending: number; operators: number } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    Promise.all([
      listPlatformCompanies({ accessToken: ctx.accessToken, query: { limit: 100 } }),
      listPlatformInvitations({ accessToken: ctx.accessToken }),
      listPlatformOperators({ accessToken: ctx.accessToken }),
    ])
      .then(([companies, invitations, operators]) => {
        if (!active) return
        const rows = companies.items ?? []
        setCounts({
          companies: rows.length,
          active: rows.filter((company) => company.status === "active").length,
          pending: (invitations.items ?? []).filter((invitation) => invitation.status === "pending").length,
          operators: (operators.items ?? []).length,
        })
      })
      .catch((cause) => {
        if (!active) return
        setError(describeError(cause, "platform_unavailable"))
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [ctx.accessToken, ctx.reload])

  if (loading) return <LoadingState label={t("Loading")} />
  if (error) return <ErrorState title={t("The platform overview could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} />

  const cells = [
    { label: t("Active Tenant Companies"), value: counts?.active ?? 0, detail: t("Strict tenant data boundary enforced") },
    { label: t("Tenant Portfolio"), value: counts?.companies ?? 0, detail: t("All companies") },
    { label: t("Pending Invitations"), value: counts?.pending ?? 0, detail: t("Simulated onboarding tokens") },
    { label: t("Platform Operators"), value: counts?.operators ?? 0, detail: t("100% Verified MFA (AAL2)") },
  ]

  return (
    <div className="space-y-4">
      <p className="rounded-[6px] border border-[var(--sq-border)] bg-[var(--sq-surface-subtle)] p-3 text-xs text-[var(--sq-ink-700)]">
        {t("Platform operators only enter an individual Company Workspace via an explicit context transition.")}
      </p>

      <section className="grid grid-cols-2 gap-px overflow-hidden rounded-[8px] border border-[var(--sq-border)] bg-[var(--sq-border)] lg:grid-cols-4">
        {cells.map((cell) => (
          <div key={cell.label} className="bg-white p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--sq-ink-600)]">{cell.label}</p>
            <p className="mt-1 text-2xl font-semibold sq-tabular text-[var(--sq-ink-950)]">{cell.value}</p>
            <p className="mt-0.5 text-[11px] text-[var(--sq-ink-600)]">{cell.detail}</p>
          </div>
        ))}
      </section>

      <section className="sq-panel p-4">
        <h2 className="text-sm font-semibold text-[var(--sq-ink-950)]">{t("Tenant Portfolio")}</h2>
        <p className="mt-1 text-xs text-[var(--sq-ink-600)]">{t("SENTRIQ SAAS CONTROL PLANE")}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link className="sq-btn-primary" href="/platform/companies">
            {t("Manage Companies")}
          </Link>
          <Link className="sq-btn-secondary" href="/platform/operators">
            {t("Platform Operators")}
          </Link>
          <Link className="sq-btn-secondary" href="/platform/invitations">
            {t("Platform Invitations")}
          </Link>
          <Link className="sq-btn-secondary" href="/platform/access">
            {t("Platform Access & Governance Model")}
          </Link>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Chip>{t("Enabled Module Grants")}</Chip>
          <span className="text-[11px] text-[var(--sq-ink-600)]">{t("Default 1-year runtime configurable")}</span>
        </div>
      </section>
    </div>
  )
}
