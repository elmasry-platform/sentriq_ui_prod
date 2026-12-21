"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { Plus } from "lucide-react"

import { Chip, StatusBadge } from "@/components/sentriq/journey/Badges"
import { Bdi, Code } from "@/components/sentriq/journey/Bdi"
import { JourneyShell, enterCompanyWorkspace, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { EmptyState, ErrorState, LoadingState } from "@/components/sentriq/states"
import {
  JourneyApiError,
  listPlatformCompanies,
  newIdempotencyKey,
  provisionCompany,
  setCompanyStatus,
  type PlatformCompany,
} from "@/lib/sentriq/journey/api"
import { useJourneyT } from "@/lib/sentriq/journey/i18n"
import { useJourneyHead } from "@/lib/sentriq/journey/i18n"
import { useJourneyErrorText } from "@/lib/sentriq/journey/errors"

/**
 * S26 — Tenant companies.
 *
 * Provisioning creates the tenant, its default one-year HSE Core entitlement and
 * a pending superadmin invitation in one transaction. Suspending needs a reason
 * and is refused by the server without one. Entering a tenant is an explicit
 * context transition, never a silent switch.
 */
export default function PlatformCompaniesPage() {
  return (
    <JourneyShell
      title="Tenant Companies"
      subtitle="Provision isolated customer tenants, configure company lifecycle status, and manage module entitlements."
    >
      {(ctx) => <CompaniesScreen ctx={ctx} />}
    </JourneyShell>
  )
}

function CompaniesScreen({ ctx }: { ctx: JourneyContext }) {
  const t = useJourneyT()
  const head = useJourneyHead()
  const describeError = useJourneyErrorText()
  const [companies, setCompanies] = useState<PlatformCompany[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState("")
  const [dialogOpen, setDialogOpen] = useState(false)
  const [entering, setEntering] = useState<string | null>(null)
  const canManage = ctx.allows("managePlatformTenants")

  /**
   * Opening a company workspace is a recorded entry, not a silent switch: the entry call is made first so the
   * database writes the audit event and answers the company it entered, and the frame then lands inside with that
   * name and code. If the entry is refused the operator stays on this screen and reads why.
   */
  const openWorkspace = async (companyId: string) => {
    setEntering(companyId)
    setError(null)
    try {
      await enterCompanyWorkspace(companyId, { accessToken: ctx.accessToken })
    } catch (cause) {
      setError(describeError(cause, t("The company could not load")))
      setEntering(null)
    }
  }

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    listPlatformCompanies({ accessToken: ctx.accessToken, query: { q: query.trim() || undefined, limit: 100 } })
      .then((page) => active && setCompanies(page.items ?? []))
      .catch((cause) => {
        if (!active) return
        setError(describeError(cause, "companies_unavailable"))
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [ctx.accessToken, query, ctx.reload])

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <input
          type="search"
          className="w-64 rounded-[5px] border border-[var(--sq-border-strong)] bg-[var(--sq-surface)] px-2 py-1.5 text-sm"
          placeholder={t("Search companies...")}
          aria-label={t("Search companies...")}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {canManage ? (
          <button type="button" className="sq-btn-primary" onClick={() => setDialogOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t("Create Company")}
          </button>
        ) : (
          <span className="text-xs text-[var(--sq-ink-600)]">{t("Your access envelope is read-only for tenants.")}</span>
        )}
      </div>

      {loading ? (
        <LoadingState label={t("Loading")} />
      ) : error ? (
        <ErrorState title={t("The tenant portfolio could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} />
      ) : companies.length === 0 ? (
        <EmptyState title={t("No tenant companies yet")} hint={t("Provision the first company to start.")} />
      ) : (
        <section className="sq-panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-[var(--sq-surface-subtle)] text-[11px] uppercase tracking-wide text-[var(--sq-ink-600)]">
                  {head(["Company & Code", "Primary Superadmin", "Active Modules", "Status", "Actions"]).map((label) => (
                    <th key={label} className="px-4 py-2 text-start font-semibold">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sq-border-subtle)]">
                {companies.map((company) => (
                  <tr key={company.id}>
                    <td className="px-4 py-2">
                      <Link href={`/platform/companies/detail?companyId=${company.id}`} className="font-medium text-[var(--sq-blue-700)] hover:underline">
                        {company.name}
                      </Link>
                      <p className="flex items-center gap-2 text-[11px] text-[var(--sq-ink-600)]">
                        <Code>{company.code}</Code>
                        {company.region ? <span>{company.region}</span> : null}
                        {company.activeSince ? (
                          <span>
                            · <Bdi>{company.activeSince}</Bdi>
                          </span>
                        ) : null}
                      </p>
                    </td>
                    <td className="px-4 py-2">
                      <Bdi>{company.primarySuperadminEmail ?? "—"}</Bdi>
                    </td>
                    <td className="px-4 py-2 sq-tabular">{company.activeModuleCount ?? "—"}</td>
                    <td className="px-4 py-2">
                      <StatusBadge status={company.status} />
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={`/platform/companies/detail?companyId=${company.id}`} className="text-xs font-semibold text-[var(--sq-blue-700)] hover:underline">
                          {t("Manage Modules")}
                        </Link>
                        <button
                          type="button"
                          className="text-xs font-semibold text-[var(--sq-blue-700)] hover:underline"
                          disabled={entering === company.id}
                          onClick={() => void openWorkspace(company.id)}
                        >
                          {t("Open Workspace")}
                        </button>
                        {canManage ? (
                          <button
                            type="button"
                            className="text-xs font-semibold text-[var(--sq-critical-ink)] hover:underline"
                            onClick={async () => {
                              const next = company.status === "active" ? "suspended" : "active"
                              const reason = window.prompt(t("Give a reason for this status change")) ?? ""
                              if (!reason.trim()) return
                              try {
                                await setCompanyStatus(company.id, { accessToken: ctx.accessToken }, { status: next, reason: reason.trim() })
                                ctx.reload()
                              } catch (cause) {
                                setError(describeError(cause, "status_failed"))
                              }
                            }}
                          >
                            {company.status === "active" ? t("Suspend") : t("Activate")}
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {dialogOpen ? <ProvisionDialog ctx={ctx} onClose={() => setDialogOpen(false)} /> : null}
    </div>
  )
}

function ProvisionDialog({ ctx, onClose }: { ctx: JourneyContext; onClose: () => void }) {
  const t = useJourneyT()
  const [name, setName] = useState("")
  const [nameAr, setNameAr] = useState("")
  const [code, setCode] = useState("")
  const [industry, setIndustry] = useState("")
  const [region, setRegion] = useState("")
  const [superadminName, setSuperadminName] = useState("")
  const [superadminEmail, setSuperadminEmail] = useState("")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // One key per provisioning attempt: a retry after a failure reuses it, so a network retry cannot
  // provision the same company twice. A successful provision closes the dialog, so the next one is fresh.
  const [provisionKey, setProvisionKey] = useState(() => newIdempotencyKey())

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [onClose])

  async function submit() {
    if (!name.trim() || !code.trim() || !superadminName.trim() || !superadminEmail.trim()) {
      setError(t("Company name, tenant code, superadmin name and email are required."))
      return
    }
    setSaving(true)
    setError(null)
    try {
      await provisionCompany(
        { accessToken: ctx.accessToken, idempotencyKey: provisionKey },
        {
          name: name.trim(),
          nameAr: nameAr.trim() || undefined,
          code: code.trim().toUpperCase(),
          industry: industry.trim() || undefined,
          region: region.trim() || undefined,
          superadminName: superadminName.trim(),
          superadminEmail: superadminEmail.trim(),
        },
      )
      setProvisionKey(newIdempotencyKey())
      ctx.reload()
      onClose()
    } catch (cause) {
      if (cause instanceof JourneyApiError && cause.code === "code_taken") setError(t("That tenant code is already in use."))
      else setError(cause instanceof JourneyApiError ? cause.message : t("The company could not be provisioned."))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" role="presentation" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="provision-title"
        className="w-full max-w-lg rounded-[8px] border border-[var(--sq-border)] bg-[var(--sq-surface)] p-4 shadow-[0_12px_32px_rgba(14,16,19,0.14)]"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="provision-title" className="text-base font-semibold text-[var(--sq-ink-950)]">
          {t("Provision New Tenant Company")}
        </h2>
        <p className="mt-1 text-xs text-[var(--sq-ink-600)]">
          {t("Creates an isolated tenant boundary, grants default 1-year HSE Core availability, and issues the Superadmin invitation that appears in Platform Invitations.")}
        </p>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Company Name (English)")} *
            <input className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Tenant Code")} *
            <input
              dir="ltr"
              className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 font-mono text-sm"
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
            />
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Company Name (Arabic)")}
            <input dir="rtl" className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" value={nameAr} onChange={(event) => setNameAr(event.target.value)} />
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Industry")}
            <input className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" value={industry} onChange={(event) => setIndustry(event.target.value)} />
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Region")}
            <input className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" value={region} onChange={(event) => setRegion(event.target.value)} />
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
            {t("Initial Superadmin Name")} *
            <input className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" value={superadminName} onChange={(event) => setSuperadminName(event.target.value)} />
          </label>
          <label className="block text-xs font-semibold text-[var(--sq-ink-700)] sm:col-span-2">
            {t("Superadmin Email")} *
            <input
              type="email"
              dir="ltr"
              className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
              value={superadminEmail}
              onChange={(event) => setSuperadminEmail(event.target.value)}
            />
          </label>
        </div>

        {error ? <p className="mt-2 text-xs text-[var(--sq-critical-ink)]">{error}</p> : null}

        <div className="mt-4 flex items-center justify-end gap-2">
          <button type="button" className="sq-btn-secondary" onClick={onClose}>
            {t("Cancel")}
          </button>
          <button type="button" className="sq-btn-primary" onClick={submit} disabled={saving}>
            {saving ? t("Saving") : t("Provision Tenant & Issue Invite")}
          </button>
        </div>
      </div>
    </div>
  )
}
