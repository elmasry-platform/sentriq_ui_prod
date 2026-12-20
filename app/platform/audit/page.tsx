"use client"

import { useCallback, useEffect, useState } from "react"

import { Bdi } from "@/components/sentriq/journey/Bdi"
import { JourneyShell, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { ErrorState, LoadingState } from "@/components/sentriq/states"
import { listPlatformAudit, type PlatformAuditEvent } from "@/lib/sentriq/journey/api"
import { useJourneyErrorText } from "@/lib/sentriq/journey/errors"
import { useJourneyT } from "@/lib/sentriq/journey/i18n"

/**
 * The audit trail, read-only by construction.
 *
 * Nothing on this screen changes a record: it lists what the backend already wrote, and the route behind it has no
 * write counterpart. The actor shown is the authenticated identity the database recorded, never one supplied by a
 * browser - which is the whole point of being able to open this screen at all.
 */
// Read-only by construction: this screen has no write call and the route behind it has no write counterpart.
export default function PlatformAuditPage() {
  return (
    <JourneyShell
      title="Audit Trail"
      subtitle="What the platform recorded, who did it, and in which role. Read-only: nothing here can be edited."
    >
      {(ctx) => <AuditScreen ctx={ctx} />}
    </JourneyShell>
  )
}

function AuditScreen({ ctx }: { ctx: JourneyContext }) {
  const t = useJourneyT()
  const errorText = useJourneyErrorText()
  const [rows, setRows] = useState<PlatformAuditEvent[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [entriesOnly, setEntriesOnly] = useState(true)

  const load = useCallback(async () => {
    setError(null)
    try {
      const page = await listPlatformAudit({
        accessToken: ctx.accessToken,
        action: entriesOnly ? "platform.company.enter" : undefined,
        limit: 100,
      })
      setRows(page.items ?? [])
    } catch (cause) {
      setError(errorText(cause, "The audit trail could not load"))
      setRows([])
    }
  }, [ctx.accessToken, entriesOnly, errorText, t])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[var(--sq-ink-600)]">
          {t("Every row is written by the backend from the authenticated session. Rows are append-only and cannot be edited here.")}
        </p>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-[var(--sq-ink-700)]">
            <input type="checkbox" checked={entriesOnly} onChange={(e) => setEntriesOnly(e.target.checked)} />
            {t("Company entry events only")}
          </label>
          <button type="button" className="sq-btn-secondary" onClick={() => void load()}>
            {t("Reload")}
          </button>
        </div>
      </div>

      {error ? <ErrorState title={error} onRetry={() => void load()} retryLabel={t("Try again")} /> : null}

      {rows === null ? (
        <LoadingState label={t("Loading")} />
      ) : rows.length === 0 ? (
        <div className="sq-panel p-6 text-sm text-[var(--sq-ink-700)]">
          {entriesOnly
            ? t("No company entry events match this filter.")
            : t("No platform events are recorded yet.")}
        </div>
      ) : (
        <div className="sq-panel overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead className="border-b border-[var(--sq-border)] text-[11px] uppercase tracking-wide text-[var(--sq-ink-600)]">
              <tr>
                <th className="px-3 py-2 text-start">{t("When")}</th>
                <th className="px-3 py-2 text-start">{t("Actor")}</th>
                <th className="px-3 py-2 text-start">{t("Role")}</th>
                <th className="px-3 py-2 text-start">{t("Company")}</th>
                <th className="px-3 py-2 text-start">{t("Action")}</th>
                <th className="px-3 py-2 text-start">{t("Outcome")}</th>
                <th className="px-3 py-2 text-start">{t("Reason")}</th>
                <th className="px-3 py-2 text-start">{t("Correlation")}</th>
                <th className="px-3 py-2 text-start">{t("Recorded summary")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id ?? `${row.at}-${row.correlationId}`} className="border-b border-[var(--sq-border)] last:border-0">
                  <td className="whitespace-nowrap px-3 py-2"><Bdi>{row.at ?? "—"}</Bdi></td>
                  <td className="px-3 py-2">
                    <div className="font-medium text-[var(--sq-ink-900)]">{row.actor.name ?? row.actor.email ?? row.actor.id ?? "—"}</div>
                    {row.actor.email ? <div className="text-[11px] text-[var(--sq-ink-600)]"><Bdi>{row.actor.email}</Bdi></div> : null}
                  </td>
                  <td className="px-3 py-2">
                    <div>{row.actor.platformRole ?? "—"}</div>
                    <div className="text-[11px] text-[var(--sq-ink-600)]">{row.actor.kind}</div>
                  </td>
                  <td className="px-3 py-2">
                    <div className="font-medium text-[var(--sq-ink-900)]">{row.company?.name ?? "—"}</div>
                    {row.company?.code ? <div className="text-[11px] text-[var(--sq-ink-600)]"><Bdi>{row.company.code}</Bdi></div> : null}
                  </td>
                  <td className="px-3 py-2"><Bdi>{row.action ?? "—"}</Bdi></td>
                  <td className="px-3 py-2">{row.outcome ?? "—"}</td>
                  <td className="max-w-[220px] break-words px-3 py-2 text-[11px] text-[var(--sq-ink-700)]"><Bdi>{row.note ?? "—"}</Bdi></td>
                  <td className="px-3 py-2"><Bdi>{row.correlationId ?? "—"}</Bdi></td>
                  <td className="max-w-[280px] break-words px-3 py-2 text-[11px] text-[var(--sq-ink-700)]">
                    <Bdi>{JSON.stringify(row.summary ?? {})}</Bdi>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
