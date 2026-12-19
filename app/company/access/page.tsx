"use client"

import { Suspense, useEffect, useState } from "react"
import { useSearchParams } from "next/navigation"

import { StatusBadge } from "@/components/sentriq/journey/Badges"
import { Bdi } from "@/components/sentriq/journey/Bdi"
import { TechnicalLabel } from "@/components/sentriq/journey/TechnicalLabel"
import { JourneyShell, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { ErrorState, LoadingState } from "@/components/sentriq/states"
import {
  createAccessRule,
  createInvitation,
  getPermissionCatalogue,
  JourneyApiError,
  listAccessRules,
  listCompanyInvitations,
  listPeople,
  resendCompanyInvitation,
  updateAccessRule,
  type AccessRule,
  type CatalogueEntry,
  type CompanyInvitation,
  type Person,
} from "@/lib/sentriq/journey/api"
import { useJourneyLang, useJourneyT } from "@/lib/sentriq/journey/i18n"
import { useJourneyHead } from "@/lib/sentriq/journey/i18n"

/**
 * S07 — Company access and delegation envelope.
 *
 * The three-state control renders the precedence the server applies: a
 * task-scope deny beats a broader allow, and where it does the screen prints the
 * reason inline. Changing a rule to denied requires a reason. Invitations are
 * issued here too, and an expired one can be resent with a fresh expiry.
 */
/** The three scope kinds the server sends, in the page's language. */
const SCOPE_AR: Readonly<Record<string, string>> = { company: "الشركة", site: "الموقع", task: "المهمة" }

export default function CompanyAccessPage() {
  return (
    <Suspense fallback={null}>
      <JourneyShell title="Company Access & Delegation Envelope" subtitle="The envelope shows what a person may do, at which scope, and why a rule wins.">
        {(ctx) => <AccessScreen ctx={ctx} />}
      </JourneyShell>
    </Suspense>
  )
}

function AccessScreen({ ctx }: { ctx: JourneyContext }) {
  const t = useJourneyT()
  const lang = useJourneyLang()
  const head = useJourneyHead()
  const search = useSearchParams()
  const tab = search?.get("tab") === "invitations" ? "invitations" : "rules"
  const [people, setPeople] = useState<Person[]>([])
  const [personId, setPersonId] = useState("")
  const [rules, setRules] = useState<AccessRule[]>([])
  const [invitations, setInvitations] = useState<CompanyInvitation[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [denyFor, setDenyFor] = useState<AccessRule | null>(null)
  const [denyReason, setDenyReason] = useState("")
  const [recipient, setRecipient] = useState("")
  const [email, setEmail] = useState("")
  const [roleLabel, setRoleLabel] = useState("inspector")
  const [siteScope, setSiteScope] = useState("")
  const [catalogue, setCatalogue] = useState<CatalogueEntry[]>([])
  const [newCapability, setNewCapability] = useState("")
  const [newRule, setNewRule] = useState<"allowed" | "denied">("allowed")
  const [newReason, setNewReason] = useState("")
  const [createError, setCreateError] = useState("")
  const [creating, setCreating] = useState(false)
  const canManage = ctx.allows("manageCompanyAccess")

  useEffect(() => {
    if (!ctx.tenant) {
      setLoading(false)
      return
    }
    let active = true
    setLoading(true)
    Promise.all([
      listPeople({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id, query: { limit: 100 } }),
      listCompanyInvitations({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id }),
    ])
      .then(([peoplePage, invitationPage]) => {
        if (!active) return
        setPeople(peoplePage.items ?? [])
        setInvitations(invitationPage.items ?? [])
        setPersonId((current) => current || (peoplePage.items?.[0]?.id ?? ""))
      })
      .catch((cause) => {
        if (!active) return
        setError(cause instanceof JourneyApiError ? cause.message : "access_unavailable")
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [ctx.accessToken, ctx.tenant, ctx.reload])

  // The catalogue is what the create control offers: a key the person does not already hold a rule for. It is read
  // only when the caller may write, because the database decides who may see it.
  useEffect(() => {
    if (!ctx.tenant || !canManage) return
    let active = true
    getPermissionCatalogue({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id })
      .then((page) => active && setCatalogue(page.items ?? []))
      .catch(() => active && setCatalogue([]))
    return () => {
      active = false
    }
  }, [ctx.accessToken, ctx.tenant, canManage, ctx.reload])

  useEffect(() => {
    if (!ctx.tenant || !personId) return
    let active = true
    listAccessRules({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id, query: { personId } })
      .then((page) => active && setRules(page.items ?? []))
      .catch(() => active && setRules([]))
    return () => {
      active = false
    }
  }, [ctx.accessToken, ctx.tenant, personId])

  if (loading) return <LoadingState label={t("Loading")} />
  if (error) return <ErrorState title={t("Company access could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} />

  async function setRule(rule: AccessRule, next: "inherited" | "allowed" | "denied", reason?: string) {
    try {
      await updateAccessRule(rule.id, { accessToken: ctx.accessToken, tenantId: ctx.tenant?.id }, {
        rule: next,
        explicitDenyReason: next === "denied" ? reason : undefined,
      })
      ctx.reload()
      setDenyFor(null)
      setDenyReason("")
    } catch (cause) {
      if (cause instanceof JourneyApiError && cause.code === "deny_reason_required") {
        setDenyFor(rule)
      } else {
        setError(cause instanceof JourneyApiError ? cause.message : "rule_failed")
      }
    }
  }

  async function addRule() {
    if (!ctx.tenant || !personId || !newCapability) return
    if (newRule === "denied" && newReason.trim().length < 3) {
      setCreateError(t("A deny needs a reason of at least 3 characters."))
      return
    }
    setCreating(true)
    setCreateError("")
    try {
      await createAccessRule({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id }, {
        personId,
        capabilityKey: newCapability,
        scopeType: "company",
        rule: newRule,
        explicitDenyReason: newRule === "denied" ? newReason.trim() : undefined,
      })
      setNewCapability("")
      setNewReason("")
      setNewRule("allowed")
      ctx.reload()
    } catch (cause) {
      setCreateError(cause instanceof JourneyApiError ? cause.message : "rule_create_failed")
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <a href="/company/access" className={`rounded-[4px] border px-2 py-1 text-xs font-semibold ${tab === "rules" ? "border-[var(--sq-blue-600)] bg-[var(--sq-blue-50)] text-[var(--sq-blue-700)]" : "border-[var(--sq-border)]"}`}>
          {t("Capability envelope")}
        </a>
        <a href="/company/access?tab=invitations" className={`rounded-[4px] border px-2 py-1 text-xs font-semibold ${tab === "invitations" ? "border-[var(--sq-blue-600)] bg-[var(--sq-blue-50)] text-[var(--sq-blue-700)]" : "border-[var(--sq-border)]"}`}>
          {t("Invitations")}
        </a>
      </div>

      {tab === "rules" ? (
        <section className="sq-panel overflow-hidden">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sq-border)] px-4 py-2.5">
            <label className="flex items-center gap-2 text-xs font-semibold text-[var(--sq-ink-700)]">
              {t("Person")}
              <select className="rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1 text-sm" value={personId} onChange={(event) => setPersonId(event.target.value)}>
                {people.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </select>
            </label>
            {!canManage ? <span className="text-[11px] text-[var(--sq-ink-600)]">{t("Your access envelope is read-only for company access rules.")}</span> : null}
          </header>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-[var(--sq-surface-subtle)] text-[11px] uppercase tracking-wide text-[var(--sq-ink-600)]">
                  {head(["Capability", "Scope", "Rule", "Reason"]).map((label) => (
                    <th key={label} className="px-4 py-2 text-start font-semibold">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sq-border-subtle)]">
                {rules.map((rule) => (
                  <tr key={rule.id}>
                    <td className="px-4 py-2">
                      <TechnicalLabel name={rule.capabilityLabel} nameAr={rule.capabilityLabelAr} fallbackKey={rule.capabilityKey} />
                    </td>
                    <td className="px-4 py-2 text-xs">
                      {/* Scope is a Latin pair even on an Arabic page, so it reads
                          left to right as one phrase: type, then the record. */}
                      <bdi dir="ltr" className="inline-block">
                        {lang === "ar" ? (SCOPE_AR[rule.scopeType] ?? rule.scopeType) : rule.scopeType}
                        {rule.scopeDetail ? <span className="text-[var(--sq-ink-600)]"> · {lang === "ar" && rule.scopeDetailAr ? rule.scopeDetailAr : rule.scopeDetail}</span> : null}
                      </bdi>
                    </td>
                    <td className="px-4 py-2">
                      <div className="inline-flex overflow-hidden rounded-[4px] border border-[var(--sq-border-strong)]">
                        {(["inherited", "allowed", "denied"] as const).map((value) => (
                          <button
                            key={value}
                            type="button"
                            disabled={!canManage}
                            aria-pressed={rule.rule === value}
                            className={`px-2 py-1 text-[11px] font-semibold ${
                              rule.rule === value
                                ? value === "denied"
                                  ? "bg-[var(--sq-critical-bg)] text-[var(--sq-critical-ink)]"
                                  : value === "allowed"
                                    ? "bg-[var(--sq-success-bg)] text-[var(--sq-success-ink)]"
                                    : "bg-[var(--sq-surface-subtle)] text-[var(--sq-ink-700)]"
                                : "bg-[var(--sq-surface)] text-[var(--sq-ink-500)]"
                            }`}
                            onClick={() => {
                              if (value === "denied") setDenyFor(rule)
                              else void setRule(rule, value)
                            }}
                          >
                            {t(value === "inherited" ? "Inherited" : value === "allowed" ? "Allowed" : "Denied")}
                          </button>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-2 text-[11px] text-[var(--sq-critical-ink)]">{(lang === "ar" && rule.explicitDenyReasonAr ? rule.explicitDenyReasonAr : rule.explicitDenyReason) ?? ""}</td>
                  </tr>
                ))}
                {rules.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-4 text-xs text-[var(--sq-ink-600)]">
                      {t("No capability rule is recorded for this person yet.")}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
          {canManage ? (
            <div className="border-t border-[var(--sq-border)] px-4 py-3">
              <h2 className="text-xs font-semibold text-[var(--sq-ink-700)]">{t("Add a capability rule")}</h2>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-4">
                <select
                  className="rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
                  value={newCapability}
                  onChange={(event) => setNewCapability(event.target.value)}
                >
                  <option value="">{t("Capability")}</option>
                  {catalogue
                    .filter((entry) => !rules.some((rule) => rule.capabilityKey === entry.permissionKey))
                    .map((entry) => (
                      <option key={entry.permissionKey} value={entry.permissionKey}>
                        {lang === "ar" && entry.labelAr ? entry.labelAr : (entry.labelEn ?? entry.permissionKey)}
                      </option>
                    ))}
                </select>
                <select
                  className="rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
                  value={newRule}
                  onChange={(event) => setNewRule(event.target.value === "denied" ? "denied" : "allowed")}
                >
                  <option value="allowed">{t("Allowed")}</option>
                  <option value="denied">{t("Denied")}</option>
                </select>
                <input
                  className="rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
                  placeholder={newRule === "denied" ? t("Reason (required for a deny)") : t("Reason (optional)")}
                  value={newReason}
                  onChange={(event) => setNewReason(event.target.value)}
                />
                <button
                  type="button"
                  className="sq-btn-primary"
                  disabled={creating || !newCapability}
                  onClick={() => void addRule()}
                >
                  {t("Add rule")}
                </button>
              </div>
              {createError ? <p className="mt-1 text-xs text-[var(--sq-critical-ink)]">{createError}</p> : null}
            </div>
          ) : null}
        </section>
      ) : (
        <section className="space-y-3">
          <div className="sq-panel p-4">
            <h2 className="text-sm font-semibold text-[var(--sq-ink-950)]">{t("Invite Company Member (Simulated)")}</h2>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-4">
              <input className="rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" placeholder={t("Full Name")} value={recipient} onChange={(event) => setRecipient(event.target.value)} />
              <input type="email" dir="ltr" className="rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" placeholder={t("Corporate Email")} value={email} onChange={(event) => setEmail(event.target.value)} />
              <select className="rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" value={roleLabel} onChange={(event) => setRoleLabel(event.target.value)}>
                {["company_admin", "hse_reviewer", "supervisor", "inspector", "worker"].map((value) => (
                  <option key={value} value={value}>
                    {value.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
              <input className="rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" placeholder={t("Primary Site Scope")} value={siteScope} onChange={(event) => setSiteScope(event.target.value)} />
            </div>
            {error ? <p className="mt-1 text-xs text-[var(--sq-critical-ink)]">{error}</p> : null}
            <button
              type="button"
              className="sq-btn-primary mt-2"
              disabled={!canManage}
              onClick={async () => {
                if (!recipient.trim() || !email.trim()) {
                  setError(t("Full Name and Corporate Email are required."))
                  return
                }
                try {
                  await createInvitation({ accessToken: ctx.accessToken, tenantId: ctx.tenant?.id }, {
                    recipientName: recipient.trim(),
                    email: email.trim(),
                    roleLabel,
                    siteScope: siteScope.trim() || null,
                  })
                  setRecipient("")
                  setEmail("")
                  ctx.reload()
                } catch (cause) {
                  setError(cause instanceof JourneyApiError ? cause.message : "invite_failed")
                }
              }}
            >
              {t("Record Simulated Invitation")}
            </button>
          </div>

          <section className="sq-panel overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                <tr className="bg-[var(--sq-surface-subtle)] text-[11px] uppercase tracking-wide text-[var(--sq-ink-600)]">
                  {head(["Invitee", "Role & Scope", "Expires", "Status", "Action"]).map((label) => (
                    <th key={label} className="px-4 py-2 text-start font-semibold">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
                <tbody className="divide-y divide-[var(--sq-border-subtle)]">
                  {invitations.map((invitation) => (
                    <tr key={invitation.id}>
                      <td className="px-4 py-2">
                        <p className="font-medium">{invitation.recipientName}</p>
                        <p className="text-[11px] text-[var(--sq-ink-600)]">
                          <Bdi>{invitation.email}</Bdi>
                        </p>
                      </td>
                      <td className="px-4 py-2 text-xs">
                        {invitation.roleLabel}
                        {invitation.siteScope ? <span className="text-[var(--sq-ink-600)]"> · {invitation.siteScope}</span> : null}
                      </td>
                      <td className="px-4 py-2">
                        <Bdi>{invitation.expiresDate}</Bdi>
                      </td>
                      <td className="px-4 py-2">
                        <StatusBadge status={invitation.status} />
                      </td>
                      <td className="px-4 py-2">
                        {canManage && (invitation.status === "expired" || invitation.status === "pending") ? (
                          <button
                            type="button"
                            className="text-xs font-semibold text-[var(--sq-blue-700)] hover:underline"
                            onClick={async () => {
                              try {
                                await resendCompanyInvitation(invitation.id, { accessToken: ctx.accessToken, tenantId: ctx.tenant?.id })
                                ctx.reload()
                              } catch (cause) {
                                setError(cause instanceof JourneyApiError ? cause.message : "resend_failed")
                              }
                            }}
                          >
                            {t("Resend expired")}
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
        </section>
      )}

      {denyFor ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" role="presentation" onClick={() => setDenyFor(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="deny-title"
            className="w-full max-w-md rounded-[8px] border border-[var(--sq-border)] bg-[var(--sq-surface)] p-4 shadow-[0_12px_32px_rgba(14,16,19,0.14)]"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="deny-title" className="text-base font-semibold text-[var(--sq-ink-950)]">
              {t("Explicit deny reason")}
            </h2>
            <p className="mt-1 text-xs text-[var(--sq-ink-600)]">
              {t("An explicit deny always beats a broader allow. Say why this capability is denied so the record explains itself.")}
            </p>
            <textarea
              className="mt-2 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
              rows={3}
              value={denyReason}
              onChange={(event) => setDenyReason(event.target.value)}
            />
            <div className="mt-3 flex items-center justify-end gap-2">
              <button type="button" className="sq-btn-secondary" onClick={() => setDenyFor(null)}>
                {t("Cancel")}
              </button>
              <button
                type="button"
                className="sq-btn-primary"
                disabled={denyReason.trim() === ""}
                onClick={() => void setRule(denyFor, "denied", denyReason.trim())}
              >
                {t("Denied")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
