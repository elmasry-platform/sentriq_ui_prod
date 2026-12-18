"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { Suspense, useEffect, useState } from "react"
import { ArrowLeft } from "lucide-react"

import { Chip } from "@/components/sentriq/journey/Badges"
import { TechnicalLabel } from "@/components/sentriq/journey/TechnicalLabel"
import { Bdi, Code } from "@/components/sentriq/journey/Bdi"
import { JourneyShell, enterCompanyWorkspace, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { EmptyState, ErrorState, LoadingState } from "@/components/sentriq/states"
import {
  addSuperadminException,
  getPlatformCompany,
  JourneyApiError,
  patchEntitlement,
  type ModuleEntitlement,
  type PlatformCompany,
  type SuperadminException,
} from "@/lib/sentriq/journey/api"
import { useJourneyT } from "@/lib/sentriq/journey/i18n"
import { useJourneyHead, useJourneyLang } from "@/lib/sentriq/journey/i18n"
import { isAmbiguous, useJourneyErrorText } from "@/lib/sentriq/journey/errors"

/**
 * S27 — Company detail (runtime configuration).
 *
 * Module availability is runtime configurable here: a state control, a duration
 * in days and an expiry date, each patched immediately. Targeted superadmin
 * exceptions are added with a rationale and an expiry, and the rationale is
 * required by the server.
 */
export default function PlatformCompanyDetailPage() {
  return (
    <Suspense fallback={null}>
      <JourneyShell title="Company configuration">
        {(ctx) => <CompanyScreen ctx={ctx} />}
      </JourneyShell>
    </Suspense>
  )
}

interface Detail extends PlatformCompany {
  entitlements: ModuleEntitlement[]
  exceptions: SuperadminException[]
}

function CompanyScreen({ ctx }: { ctx: JourneyContext }) {
  const t = useJourneyT()
  const lang = useJourneyLang()
  const head = useJourneyHead()
  const describeError = useJourneyErrorText()
  const search = useSearchParams()
  const companyId = search?.get("companyId") ?? ""
  const [company, setCompany] = useState<Detail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [exceptionOpen, setExceptionOpen] = useState(false)
  const [beneficiaryEmail, setBeneficiaryEmail] = useState("")
  const [capability, setCapability] = useState("")
  const [rationale, setRationale] = useState("")
  const [expires, setExpires] = useState("")
  const canManage = ctx.allows("managePlatformTenants")
  const [entering, setEntering] = useState(false)

  /** The entry is a recorded transition: the entry call runs first, then the frame lands inside with its name. */
  const openWorkspace = async () => {
    if (!company) return
    setEntering(true)
    setError(null)
    try {
      await enterCompanyWorkspace(company.id, { accessToken: ctx.accessToken })
    } catch (cause) {
      setError(describeError(cause, t("The company could not load")))
      setEntering(false)
    }
  }

  useEffect(() => {
    if (!companyId) return
    let active = true
    setLoading(true)
    setNotFound(false)
    getPlatformCompany(companyId, { accessToken: ctx.accessToken })
      .then((result) => {
        if (active) setCompany(result as Detail)
      })
      .catch((cause) => {
        if (!active) return
        if (cause instanceof JourneyApiError && cause.status === 404) setNotFound(true)
        else setError(describeError(cause, "company_unavailable"))
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [ctx.accessToken, companyId, ctx.reload])

  if (loading) return <LoadingState label={t("Loading")} />
  if (notFound) {
    return (
      <EmptyState
        title={t("Company not found")}
        hint={t("The tenant may have been removed.")}
        action={
          <Link className="sq-btn-secondary" href="/platform/companies">
            {t("Companies")}
          </Link>
        }
      />
    )
  }
  if (error || !company) return <ErrorState title={t("The company could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} />

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/platform/companies" className="mb-1 inline-flex items-center gap-1 text-xs font-semibold text-[var(--sq-blue-700)] hover:underline">
            <ArrowLeft className="sq-rtl-mirror h-3.5 w-3.5" aria-hidden="true" />
            {t("Companies")}
          </Link>
          <h2 className="text-lg font-semibold text-[var(--sq-ink-950)]">{company.name}</h2>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--sq-ink-600)]">
            <Code>{company.code}</Code>
            <Chip>{t(company.status === "active" ? "Active" : "Suspended")}</Chip>
            {company.industry ? <span>{company.industry}</span> : null}
            {company.region ? <span>· {company.region}</span> : null}
            {company.timezone ? <span>· {company.timezone}</span> : null}
          </p>
          <p className="mt-1 text-[11px] text-[var(--sq-ink-600)]">
            {t("Primary Superadmin")}: <Bdi>{company.primarySuperadminEmail ?? "—"}</Bdi>
          </p>
        </div>
        <button type="button" className="sq-btn-primary" disabled={entering} onClick={() => void openWorkspace()}>
          {t("Open Company Workspace")}
        </button>
      </div>

      <section className="sq-panel overflow-hidden">
        <header className="border-b border-[var(--sq-border)] px-4 py-2.5">
          <h3 className="text-sm font-semibold text-[var(--sq-ink-950)]">{t("Company Module Availability (Runtime Configurable)")}</h3>
          <p className="mt-0.5 text-[11px] text-[var(--sq-ink-600)]">
            {t("Default entitlement duration is 365 days (1 year) and can be adjusted per tenant agreement. No billing or payment engine is coupled here.")}
          </p>
        </header>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
                <tr className="bg-[var(--sq-surface-subtle)] text-[11px] uppercase tracking-wide text-[var(--sq-ink-600)]">
                  {head(["Module Availability", "Status", "Days:", "Expiry:", "Action"]).map((label) => (
                    <th key={label} className="px-4 py-2 text-start font-semibold">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
            <tbody className="divide-y divide-[var(--sq-border-subtle)]">
              {company.entitlements.map((entitlement) => (
                <tr key={entitlement.id}>
                  <td className="px-4 py-2"><TechnicalLabel name={entitlement.name} nameAr={entitlement.nameAr} fallbackKey={entitlement.moduleKey} /></td>
                  <td className="px-4 py-2">
                    <Chip>{t(entitlement.state === "enabled" ? "Enabled" : entitlement.state === "planned" ? "Planned" : "Disabled")}</Chip>
                  </td>
                  <td className="px-4 py-2">
                    <input
                      type="number"
                      min={1}
                      max={3650}
                      defaultValue={entitlement.durationDays}
                      disabled={!canManage}
                      aria-label={`${entitlement.name} ${t("Days:")}`}
                      className="w-20 rounded-[4px] border border-[var(--sq-border-strong)] px-1.5 py-1 text-sm sq-tabular"
                      onBlur={async (event) => {
                        const days = Number(event.target.value)
                        if (!Number.isFinite(days) || days === entitlement.durationDays) return
                        try {
                          await patchEntitlement(company.id, entitlement.moduleKey, { accessToken: ctx.accessToken }, { durationDays: days })
                          ctx.reload()
                        } catch (cause) {
                          setError(describeError(cause, "entitlement_failed"))
                        }
                      }}
                    />
                  </td>
                  <td className="px-4 py-2">
                    <input
                      type="date"
                      dir="ltr"
                      defaultValue={entitlement.expiresDate ?? ""}
                      disabled={!canManage}
                      aria-label={`${entitlement.name} ${t("Expiry:")}`}
                      className="rounded-[4px] border border-[var(--sq-border-strong)] px-1.5 py-1 text-sm"
                      onBlur={async (event) => {
                        const value = event.target.value
                        if (!value || value === entitlement.expiresDate) return
                        try {
                          await patchEntitlement(company.id, entitlement.moduleKey, { accessToken: ctx.accessToken }, { expiresDate: value })
                          ctx.reload()
                        } catch (cause) {
                          setError(describeError(cause, "entitlement_failed"))
                        }
                      }}
                    />
                  </td>
                  <td className="px-4 py-2">
                    {canManage ? (
                      <button
                        type="button"
                        className="text-xs font-semibold text-[var(--sq-blue-700)] hover:underline"
                        onClick={async () => {
                          try {
                            await patchEntitlement(
                              company.id,
                              entitlement.id,
                              { accessToken: ctx.accessToken },
                              { state: entitlement.state === "enabled" ? "disabled" : "enabled" },
                            )
                            ctx.reload()
                          } catch (cause) {
                            setError(describeError(cause, "entitlement_failed"))
                          }
                        }}
                      >
                        {entitlement.state === "enabled" ? t("Disable") : t("Enable")}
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

      <section className="sq-panel overflow-hidden">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sq-border)] px-4 py-2.5">
          <div>
            <h3 className="text-sm font-semibold text-[var(--sq-ink-950)]">{t("Targeted Superadmin Exceptions")}</h3>
            <p className="text-[11px] text-[var(--sq-ink-600)]">{t("Enable a targeted module/capability exception for a specific Company Superadmin.")}</p>
          </div>
          {canManage ? (
            <button type="button" className="sq-btn-secondary" onClick={() => setExceptionOpen(true)}>
              {t("Add Exception")}
            </button>
          ) : null}
        </header>
        {company.exceptions.length === 0 ? (
          <p className="px-4 py-4 text-xs text-[var(--sq-ink-600)]">{t("No targeted exceptions configured.")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-[var(--sq-surface-subtle)] text-[11px] uppercase tracking-wide text-[var(--sq-ink-600)]">
                  {head(["Beneficiary:", "Capability / Module Exception", "Governance Rationale", "Expires:", "Status"]).map((label) => (
                    <th key={label} className="px-4 py-2 text-start font-semibold">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sq-border-subtle)]">
                {company.exceptions.map((exception) => (
                  <tr key={exception.id}>
                    <td className="px-4 py-2">{exception.targetPersonName}</td>
                    <td className="px-4 py-2 text-xs"><TechnicalLabel name={exception.capabilityName} nameAr={exception.capabilityNameAr} fallbackKey={exception.capabilityName} secondary={false} /></td>
                    <td className="px-4 py-2 text-xs text-[var(--sq-ink-600)]">{exception.rationale}</td>
                    <td className="px-4 py-2">
                      <Bdi>{exception.expiresDate}</Bdi>
                    </td>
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

      {exceptionOpen ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" role="presentation" onClick={() => setExceptionOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="exception-title"
            className="w-full max-w-md rounded-[8px] border border-[var(--sq-border)] bg-[var(--sq-surface)] p-4 shadow-[0_12px_32px_rgba(14,16,19,0.14)]"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="exception-title" className="text-base font-semibold text-[var(--sq-ink-950)]">
              {t("Configure Targeted Superadmin Exception")}
            </h2>
            <div className="mt-3 space-y-3">
              <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
                {t("Beneficiary:")}
                <input
                  type="email"
                  dir="ltr"
                  className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
                  value={beneficiaryEmail}
                  onChange={(event) => setBeneficiaryEmail(event.target.value)}
                  placeholder="name@company.example"
                />
              </label>
              <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
                {t("Capability / Module Exception")}
                <input className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" value={capability} onChange={(event) => setCapability(event.target.value)} />
              </label>
              <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
                {t("Governance Rationale")}
                <textarea className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" rows={3} value={rationale} onChange={(event) => setRationale(event.target.value)} />
              </label>
              <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
                {t("Exception Expiry Date")}
                <input
                  type="date"
                  dir="ltr"
                  className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
                  value={expires}
                  onChange={(event) => setExpires(event.target.value)}
                />
              </label>
            </div>
            {error ? <p className="mt-2 text-xs text-[var(--sq-critical-ink)]">{error}</p> : null}
            <div className="mt-4 flex items-center justify-end gap-2">
              <button type="button" className="sq-btn-secondary" onClick={() => setExceptionOpen(false)}>
                {t("Cancel")}
              </button>
              <button
                type="button"
                className="sq-btn-primary"
                onClick={async () => {
                  if (!beneficiaryEmail.trim() || !capability.trim() || !rationale.trim() || !expires) {
                    setError(t("Beneficiary, capability, rationale and expiry are all required."))
                    return
                  }
                  try {
                    await addSuperadminException(company.id, { accessToken: ctx.accessToken }, {
                      beneficiaryEmail: beneficiaryEmail.trim(),
                      capabilityName: capability.trim(),
                      rationale: rationale.trim(),
                      expiresDate: expires,
                    })
                    ctx.reload()
                    setExceptionOpen(false)
                  } catch (cause) {
                    if (cause instanceof JourneyApiError && cause.code === "person_not_found") {
                      setError(t("No member of this company uses that email."))
                    } else if (isAmbiguous(cause)) {
                      setError(t("More than one member matches that email. Use the address on the member's own record."))
                    } else {
                      setError(describeError(cause, "exception_failed"))
                    }
                  }
                }}
              >
                {t("Save Exception")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
