"use client"

import { useEffect, useState } from "react"
import { Plus } from "lucide-react"

import { StatusBadge } from "@/components/sentriq/journey/Badges"
import { Bdi, Code } from "@/components/sentriq/journey/Bdi"
import { JourneyShell, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { ErrorState, LoadingState } from "@/components/sentriq/states"
import {
  issuePlatformInvitation,
  JourneyApiError,
  listPlatformCompanies,
  listPlatformInvitations,
  setPlatformInvitationStatus,
  type PlatformCompany,
  type PlatformInvitation,
} from "@/lib/sentriq/journey/api"
import { useJourneyT } from "@/lib/sentriq/journey/i18n"

/**
 * S29 — Platform invitations.
 *
 * Issuing records a pending invitation for a named superadmin at a target
 * company, expiring in 14 days. Revoking sets it revoked; re-issuing a revoked
 * invitation returns it to pending with a fresh issue date. No email is sent in
 * this phase, and the dialog says so.
 */
export default function PlatformInvitationsPage() {
  return (
    <JourneyShell
      title="Platform Invitations"
      subtitle="Issue, resend, and revoke Company Superadmin onboarding invitations. Simulated locally — no real emails are sent."
    >
      {(ctx) => <InvitationsScreen ctx={ctx} />}
    </JourneyShell>
  )
}

function InvitationsScreen({ ctx }: { ctx: JourneyContext }) {
  const t = useJourneyT()
  const [invitations, setInvitations] = useState<PlatformInvitation[]>([])
  const [companies, setCompanies] = useState<PlatformCompany[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [companyId, setCompanyId] = useState("")
  const [recipientName, setRecipientName] = useState("")
  const [email, setEmail] = useState("")
  const [roleScope, setRoleScope] = useState("company_superadmin")
  const [saving, setSaving] = useState(false)
  const canManage = ctx.allows("managePlatformInvitations")

  useEffect(() => {
    let active = true
    setLoading(true)
    Promise.all([
      listPlatformInvitations({ accessToken: ctx.accessToken }),
      listPlatformCompanies({ accessToken: ctx.accessToken, query: { limit: 100 } }),
    ])
      .then(([invitationPage, companyPage]) => {
        if (!active) return
        setInvitations(invitationPage.items ?? [])
        setCompanies(companyPage.items ?? [])
        setCompanyId((current) => current || (companyPage.items?.[0]?.id ?? ""))
      })
      .catch((cause) => {
        if (!active) return
        setError(cause instanceof JourneyApiError ? cause.message : "invitations_unavailable")
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [ctx.accessToken, ctx.reload])

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-[var(--sq-ink-600)]">
          {invitations.filter((invitation) => invitation.status === "pending").length} {t("Pending Invitations")}
        </span>
        {canManage ? (
          <button type="button" className="sq-btn-primary" onClick={() => setDialogOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t("Invite Superadmin")}
          </button>
        ) : (
          <span className="text-xs text-[var(--sq-ink-600)]">{t("Your access envelope is read-only for invitations.")}</span>
        )}
      </div>

      {loading ? (
        <LoadingState label={t("Loading")} />
      ) : error ? (
        <ErrorState title={t("The invitation list could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} />
      ) : (
        <section className="sq-panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-[var(--sq-surface-subtle)] text-[11px] uppercase tracking-wide text-[var(--sq-ink-600)]">
                  <th className="px-4 py-2 text-start font-semibold">{t("Invitee")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Target Company")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Role Scope")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Expires")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Status")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Action")}</th>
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
                    <td className="px-4 py-2">
                      <p>{invitation.companyName}</p>
                      <Code>{invitation.roleScope}</Code>
                    </td>
                    <td className="px-4 py-2 text-xs">{invitation.roleScope}</td>
                    <td className="px-4 py-2">
                      <Bdi>{invitation.expiresAt}</Bdi>
                    </td>
                    <td className="px-4 py-2">
                      <StatusBadge status={invitation.status} />
                    </td>
                    <td className="px-4 py-2">
                      {canManage && invitation.status !== "accepted" ? (
                        <button
                          type="button"
                          className="text-xs font-semibold text-[var(--sq-blue-700)] hover:underline"
                          onClick={async () => {
                            try {
                              await setPlatformInvitationStatus(
                                invitation.id,
                                { accessToken: ctx.accessToken },
                                {
                                  status: invitation.status === "revoked" ? "pending" : "revoked",
                                  email: invitation.email,
                                  companyId: invitation.companyId,
                                },
                              )
                              ctx.reload()
                            } catch (cause) {
                              setError(cause instanceof JourneyApiError ? cause.message : "status_failed")
                            }
                          }}
                        >
                          {invitation.status === "revoked" ? t("Resend") : t("Revoke")}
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

      {dialogOpen ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" role="presentation" onClick={() => setDialogOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="invite-title"
            className="w-full max-w-md rounded-[8px] border border-[var(--sq-border)] bg-white p-4 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="invite-title" className="text-base font-semibold text-[var(--sq-ink-950)]">
              {t("Issue Simulated Superadmin Invitation")}
            </h2>
            <div className="mt-3 space-y-3">
              <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
                {t("Target Tenant Company")}
                <select className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" value={companyId} onChange={(event) => setCompanyId(event.target.value)}>
                  {companies.map((company) => (
                    <option key={company.id} value={company.id}>
                      {company.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
                {t("Recipient Name")}
                <input className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" value={recipientName} onChange={(event) => setRecipientName(event.target.value)} />
              </label>
              <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
                {t("Recipient Email (No real email sent)")}
                <input
                  type="email"
                  dir="ltr"
                  className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>
              <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
                {t("Role Scope")}
                <select className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" value={roleScope} onChange={(event) => setRoleScope(event.target.value)}>
                  <option value="company_superadmin">company_superadmin</option>
                  <option value="company_admin">company_admin</option>
                </select>
              </label>
            </div>
            {error ? <p className="mt-2 text-xs text-[var(--sq-critical-ink)]">{error}</p> : null}
            <div className="mt-4 flex items-center justify-end gap-2">
              <button type="button" className="sq-btn-secondary" onClick={() => setDialogOpen(false)}>
                {t("Cancel")}
              </button>
              <button
                type="button"
                className="sq-btn-primary"
                disabled={saving}
                onClick={async () => {
                  if (!companyId || !recipientName.trim() || !email.trim()) {
                    setError(t("Target company, recipient name and email are required."))
                    return
                  }
                  setSaving(true)
                  setError(null)
                  try {
                    await issuePlatformInvitation(
                      { accessToken: ctx.accessToken },
                      { recipientName: recipientName.trim(), email: email.trim(), companyId, roleScope },
                    )
                    ctx.reload()
                    setDialogOpen(false)
                  } catch (cause) {
                    setError(cause instanceof JourneyApiError ? cause.message : t("The invitation could not be issued."))
                  } finally {
                    setSaving(false)
                  }
                }}
              >
                {saving ? t("Saving") : t("Record Simulated Invite")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
