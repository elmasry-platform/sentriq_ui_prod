"use client"

import { useEffect, useState } from "react"
import { Plus } from "lucide-react"

import { StatusBadge } from "@/components/sentriq/journey/Badges"
import { Bdi } from "@/components/sentriq/journey/Bdi"
import { JourneyShell, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { ErrorState, LoadingState } from "@/components/sentriq/states"
import {
  addPlatformOperator,
  JourneyApiError,
  listPlatformOperators,
  setPlatformOperatorStatus,
  type PlatformOperator,
} from "@/lib/sentriq/journey/api"
import { useJourneyT } from "@/lib/sentriq/journey/i18n"
import { useJourneyErrorText } from "@/lib/sentriq/journey/errors"

/**
 * S28 — Platform operators.
 *
 * Only the Platform Owner may add or deactivate a Subowner, and that is a
 * database rule (`owner_only`), not a hidden button: the control is absent for a
 * subowner and the boundary is printed, and the server refuses it anyway.
 */
export default function PlatformOperatorsPage() {
  return (
    <JourneyShell
      title="Platform Operators"
      subtitle="Platform Owner and Platform Subowner accounts. Only the Platform Owner may add or deactivate Platform Subowners."
    >
      {(ctx) => <OperatorsScreen ctx={ctx} />}
    </JourneyShell>
  )
}

function OperatorsScreen({ ctx }: { ctx: JourneyContext }) {
  const t = useJourneyT()
  const describeError = useJourneyErrorText()
  const [operators, setOperators] = useState<PlatformOperator[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [saving, setSaving] = useState(false)
  const canManage = ctx.allows("managePlatformOperators")

  useEffect(() => {
    let active = true
    setLoading(true)
    listPlatformOperators({ accessToken: ctx.accessToken })
      .then((page) => active && setOperators(page.items ?? []))
      .catch((cause) => {
        if (!active) return
        setError(describeError(cause, "operators_unavailable"))
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [ctx.accessToken, ctx.reload])

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[var(--sq-ink-600)]">{t("Platform Subowners cannot add or deactivate other Subowners")}</p>
        {canManage ? (
          <button type="button" className="sq-btn-primary" onClick={() => setDialogOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t("Add Subowner")}
          </button>
        ) : (
          <span className="rounded-[4px] border border-[var(--sq-border)] bg-[var(--sq-surface-subtle)] px-2 py-1 text-[11px] font-semibold text-[var(--sq-ink-600)]">
            {t("Owner-only control")}
          </span>
        )}
      </div>

      {loading ? (
        <LoadingState label={t("Loading")} />
      ) : error ? (
        <ErrorState title={t("The operator list could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} />
      ) : (
        <section className="sq-panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-[var(--sq-surface-subtle)] text-[11px] uppercase tracking-wide text-[var(--sq-ink-600)]">
                  <th className="px-4 py-2 text-start font-semibold">{t("Operator")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Platform Role")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("MFA Posture")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Last Logged Action")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Status")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Action")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sq-border-subtle)]">
                {operators.map((operator) => (
                  <tr key={operator.id}>
                    <td className="px-4 py-2">
                      <p className="font-medium">{operator.name}</p>
                      <p className="text-[11px] text-[var(--sq-ink-600)]">
                        <Bdi>{operator.email}</Bdi>
                      </p>
                    </td>
                    <td className="px-4 py-2">{t(operator.role === "platform_owner" ? "Platform Owner" : "Platform Subowner")}</td>
                    <td className="px-4 py-2 text-xs">{operator.mfaStatus}</td>
                    <td className="px-4 py-2 text-xs text-[var(--sq-ink-600)]">{operator.lastActionEn ?? "—"}</td>
                    <td className="px-4 py-2">
                      <StatusBadge status={operator.status} />
                    </td>
                    <td className="px-4 py-2">
                      {operator.role === "platform_owner" ? (
                        <span className="text-[11px] font-semibold text-[var(--sq-ink-600)]">{t("Primary Owner")}</span>
                      ) : canManage ? (
                        <button
                          type="button"
                          className="text-xs font-semibold text-[var(--sq-blue-700)] hover:underline"
                          onClick={async () => {
                            try {
                              await setPlatformOperatorStatus(operator.email, { accessToken: ctx.accessToken }, {
                                status: operator.status === "active" ? "deactivated" : "active",
                              })
                              ctx.reload()
                            } catch (cause) {
                              setError(describeError(cause, "status_failed"))
                            }
                          }}
                        >
                          {operator.status === "active" ? t("Deactivate") : t("Reactivate")}
                        </button>
                      ) : (
                        <span className="text-[11px] text-[var(--sq-ink-600)]">{t("Owner-only control")}</span>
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
            aria-labelledby="subowner-title"
            className="w-full max-w-md rounded-[8px] border border-[var(--sq-border)] bg-white p-4 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="subowner-title" className="text-base font-semibold text-[var(--sq-ink-950)]">
              {t("Add Platform Subowner (Owner-Only Action)")}
            </h2>
            <div className="mt-3 space-y-3">
              <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
                {t("Operator Full Name")}
                <input className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" value={name} onChange={(event) => setName(event.target.value)} />
              </label>
              <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
                {t("Platform Email")}
                <input
                  type="email"
                  dir="ltr"
                  className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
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
                  if (!name.trim() || !email.trim()) {
                    setError(t("A name and an email are required."))
                    return
                  }
                  setSaving(true)
                  setError(null)
                  try {
                    await addPlatformOperator({ accessToken: ctx.accessToken }, { name: name.trim(), email: email.trim() })
                    ctx.reload()
                    setDialogOpen(false)
                  } catch (cause) {
                    setError(cause instanceof JourneyApiError ? cause.message : t("The subowner could not be provisioned."))
                  } finally {
                    setSaving(false)
                  }
                }}
              >
                {saving ? t("Saving") : t("Provision Subowner")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
