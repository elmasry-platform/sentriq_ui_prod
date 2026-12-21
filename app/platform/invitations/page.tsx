"use client"

import { useEffect, useState } from "react"
import { Plus } from "lucide-react"

import { StatusBadge } from "@/components/sentriq/journey/Badges"
import { Bdi, Code } from "@/components/sentriq/journey/Bdi"
import { JourneyShell, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { ErrorState, LoadingState } from "@/components/sentriq/states"
import {
  issuePlatformInvitation,
  linkPlatformInvitation,
  JourneyApiError,
  listPlatformCompanies,
  listPlatformInvitations,
  setPlatformInvitationStatus,
  type PlatformCompany,
  type PlatformInvitation,
} from "@/lib/sentriq/journey/api"
import { useJourneyT } from "@/lib/sentriq/journey/i18n"
import { useJourneyHead } from "@/lib/sentriq/journey/i18n"
import { useJourneyErrorText } from "@/lib/sentriq/journey/errors"
import { buildAcceptLink } from "@/lib/portal/invite-token"
import { newIdempotencyKey } from "@/lib/sentriq/journey/api"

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
  const head = useJourneyHead()
  const describeError = useJourneyErrorText()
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
  // One key per issue attempt: a retry after a failure reuses it, so a network retry cannot issue the invitation twice.
  const [issueKey, setIssueKey] = useState(() => newIdempotencyKey())
  // The acceptance link is shown once, right after issue: the backend keeps only the hash of
  // the token, so it cannot be read back from the list afterwards. `links` keeps it for this
  // session so an operator can copy it again without re-issuing.
  const [issued, setIssued] = useState<{ id: string; email: string; link: string } | null>(null)
  const [links, setLinks] = useState<Record<string, string>>({})
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [copyFailedId, setCopyFailedId] = useState<string | null>(null)
  const canManage = ctx.allows("managePlatformInvitations")

  /** Clipboard first, then the older selection-based copy, because a staging page is often
   *  served over a host the clipboard API refuses. */
  const [linkingId, setLinkingId] = useState<string | null>(null)

  async function copyLink(text: string, id: string) {
    let ok = false
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text)
        ok = true
      }
    } catch {
      ok = false
    }
    if (!ok) {
      try {
        const area = document.createElement("textarea")
        area.value = text
        area.setAttribute("readonly", "")
        area.style.position = "fixed"
        area.style.top = "-1000px"
        document.body.appendChild(area)
        area.select()
        ok = document.execCommand("copy")
        document.body.removeChild(area)
      } catch {
        ok = false
      }
    }
    setCopiedId(ok ? id : null)
    setCopyFailedId(ok ? null : id)
  }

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
        setError(describeError(cause, "invitations_unavailable"))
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
          <button
            type="button"
            className="sq-btn-primary"
            onClick={() => {
              setIssueKey(newIdempotencyKey())
              setDialogOpen(true)
            }}
          >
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
                  {head(["Invitee", "Target Company", "Role Scope", "Expires", "Status", "Action"]).map((label) => (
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
                                // Addressed by the invitation id, so no tenant in the body.
                                { status: invitation.status === "revoked" ? "pending" : "revoked" },
                              )
                              ctx.reload()
                            } catch (cause) {
                              setError(describeError(cause, "status_failed"))
                            }
                          }}
                        >
                          {invitation.status === "revoked" ? t("Resend") : t("Revoke")}
                        </button>
                      ) : null}
                      {invitation.status === "pending" && !links[invitation.id] ? (
                        <button
                          type="button"
                          className="ms-2 text-xs font-semibold text-[var(--sq-blue-700)] hover:underline"
                          disabled={linkingId === invitation.id}
                          onClick={async () => {
                            setLinkingId(invitation.id)
                            setError(null)
                            try {
                              const minted = await linkPlatformInvitation(invitation.id, { accessToken: ctx.accessToken })
                              if (!minted.token) {
                                setError(t("The invitation could not be issued."))
                                return
                              }
                              const link = buildAcceptLink(window.location.origin, minted.token)
                              setLinks((current) => ({ ...current, [invitation.id]: link }))
                              await copyLink(link, invitation.id)
                            } catch (cause) {
                              setError(describeError(cause, "link_failed"))
                            } finally {
                              setLinkingId(null)
                            }
                          }}
                        >
                          {t("Copy link")}
                        </button>
                      ) : null}
                      {links[invitation.id] ? (
                        <button
                          type="button"
                          className="ms-2 text-xs font-semibold text-[var(--sq-blue-700)] hover:underline"
                          onClick={() => copyLink(links[invitation.id], invitation.id)}
                        >
                          {copiedId === invitation.id ? t("Copied") : t("Copy link")}
                        </button>
                      ) : null}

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
            className="w-full max-w-md rounded-[8px] border border-[var(--sq-border)] bg-[var(--sq-surface)] p-4 shadow-[0_12px_32px_rgba(14,16,19,0.14)]"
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
                    const invitation = await issuePlatformInvitation(
                      { accessToken: ctx.accessToken, idempotencyKey: issueKey },
                      { recipientName: recipientName.trim(), email: email.trim(), companyId, roleScope },
                    )
                    const token = invitation.acceptanceToken ?? ""
                    const link = token ? buildAcceptLink(window.location.origin, token) : ""
                    if (link) {
                      setLinks((current) => ({ ...current, [invitation.id]: link }))
                    }
                    setIssued({ id: invitation.id, email: invitation.email, link })
                    setCopiedId(null)
                    setCopyFailedId(null)
                    setIssueKey(newIdempotencyKey())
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

      {issued ? (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
          role="presentation"
          onClick={() => {
            setIssued(null)
            setCopiedId(null)
            setCopyFailedId(null)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="issued-title"
            className="w-full max-w-lg rounded-[8px] border border-[var(--sq-border)] bg-white p-4 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="issued-title" className="text-base font-semibold text-[var(--sq-ink-950)]">
              {t("Invitation link")}
            </h2>
            <p className="mt-1 text-xs text-[var(--sq-ink-600)]">
              <Bdi>{issued.email}</Bdi>
            </p>
            {issued.link ? (
              <>
                <p className="mt-3 text-xs text-[var(--sq-ink-600)]">{t("Send this link to the invitee. No email is sent.")}</p>
                <input
                  readOnly
                  dir="ltr"
                  aria-label={t("Invitation link")}
                  value={issued.link}
                  onFocus={(event) => event.currentTarget.select()}
                  className="mt-2 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-[11px] text-[var(--sq-ink-900)]"
                />
                {copyFailedId === issued.id ? (
                  <p className="mt-2 text-xs text-[var(--sq-critical-ink)]">{t("Copy failed. Select the link and copy it yourself.")}</p>
                ) : null}
              </>
            ) : (
              <p className="mt-3 text-xs text-[var(--sq-critical-ink)]">
                {t("The server did not return an acceptance token, so there is no link to send.")}
              </p>
            )}
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                className="sq-btn-secondary"
                onClick={() => {
                  setIssued(null)
                  setCopiedId(null)
                  setCopyFailedId(null)
                }}
              >
                {t("Close")}
              </button>
              {issued.link ? (
                <button type="button" className="sq-btn-primary" onClick={() => copyLink(issued.link, issued.id)}>
                  {copiedId === issued.id ? t("Copied") : t("Copy link")}
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
