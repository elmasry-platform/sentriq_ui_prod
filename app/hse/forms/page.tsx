"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { Plus } from "lucide-react"

import { Chip, StatusBadge } from "@/components/sentriq/journey/Badges"
import { Bdi, Code } from "@/components/sentriq/journey/Bdi"
import { JourneyShell, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { EmptyState, ErrorState, LoadingState } from "@/components/sentriq/states"
import {
  cloneForm,
  createForm,
  JourneyApiError,
  listForms,
  publishForm,
  type CompanyFormSummary,
} from "@/lib/sentriq/journey/api"
import { useJourneyT } from "@/lib/sentriq/journey/i18n"

/**
 * S12 — Company forms register.
 *
 * A new form starts as a draft at revision 1. Publishing needs the publish
 * capability; a persona without it sees the reason, not a dead button. Cloning
 * produces revision + 1 as a draft and leaves the source revision untouched,
 * because a published revision is immutable.
 */
export default function CompanyFormsPage() {
  return (
    <JourneyShell title="Company Forms" subtitle="A published revision is immutable: editing it means cloning the next revision.">
      {(ctx) => <FormsScreen ctx={ctx} />}
    </JourneyShell>
  )
}

function FormsScreen({ ctx }: { ctx: JourneyContext }) {
  const t = useJourneyT()
  const [forms, setForms] = useState<CompanyFormSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [code, setCode] = useState("")
  const [titleEn, setTitleEn] = useState("")
  const [titleAr, setTitleAr] = useState("")
  const [saving, setSaving] = useState(false)
  const canManage = ctx.allows("manageForms")
  const canPublish = ctx.allows("publishForms")

  useEffect(() => {
    if (!ctx.tenant) {
      setLoading(false)
      return
    }
    let active = true
    setLoading(true)
    listForms({ accessToken: ctx.accessToken, tenantId: ctx.tenant.id, query: { limit: 100 } })
      .then((page) => active && setForms(page.items ?? []))
      .catch((cause) => {
        if (!active) return
        setError(cause instanceof JourneyApiError ? cause.message : "forms_unavailable")
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [ctx.accessToken, ctx.tenant, ctx.reload])

  if (loading) return <LoadingState label={t("Loading")} />
  if (error) return <ErrorState title={t("The company forms register could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} />

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-[var(--sq-ink-600)]">
          {forms.length} {t("forms")}
        </span>
        <div className="flex items-center gap-2">
          {!canPublish ? <span className="text-[11px] text-[var(--sq-ink-600)]">{t("Publish restricted")}</span> : null}
          {canManage ? (
            <button type="button" className="sq-btn-primary" onClick={() => setDialogOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t("New Form")}
            </button>
          ) : (
            <span className="text-[11px] text-[var(--sq-ink-600)]">{t("Your access envelope does not allow creating forms.")}</span>
          )}
        </div>
      </div>

      {forms.length === 0 ? (
        <EmptyState
          title={t("No company forms yet")}
          hint={t("Create a blank form, or copy a starter template from the library.")}
          action={
            <div className="flex flex-wrap gap-2">
              <Link className="sq-btn-secondary" href="/hse/library">
                {t("Copy Form from Library")}
              </Link>
            </div>
          }
        />
      ) : (
        <section className="sq-panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-[var(--sq-surface-subtle)] text-[11px] uppercase tracking-wide text-[var(--sq-ink-600)]">
                  <th className="px-4 py-2 text-start font-semibold">{t("Form Template")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Revision")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Status")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Owner & Updated")}</th>
                  <th className="px-4 py-2 text-start font-semibold">{t("Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sq-border-subtle)]">
                {forms.map((form) => (
                  <tr key={form.id}>
                    <td className="px-4 py-2">
                      <Link href={`/hse/forms/builder?formId=${form.id}`} className="font-medium text-[var(--sq-blue-700)] hover:underline">
                        {form.titleEn}
                      </Link>
                      <p className="text-[11px] text-[var(--sq-ink-600)]">
                        <Code>{form.code}</Code>
                      </p>
                    </td>
                    <td className="px-4 py-2">
                      <Chip>
                        {t(form.status === "published" ? "Published" : form.status === "archived" ? "Archived" : "Draft")} · Rev {form.revision}
                      </Chip>
                    </td>
                    <td className="px-4 py-2">
                      <StatusBadge status={form.status} />
                    </td>
                    <td className="px-4 py-2 text-xs text-[var(--sq-ink-600)]">
                      {form.ownerName ?? "—"}
                      <br />
                      <Bdi>{form.updatedAt}</Bdi>
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={`/hse/forms/builder?formId=${form.id}`} className="text-xs font-semibold text-[var(--sq-blue-700)] hover:underline">
                          {t("Open in Form Builder")}
                        </Link>
                        {canManage ? (
                          <button
                            type="button"
                            className="text-xs font-semibold text-[var(--sq-blue-700)] hover:underline"
                            onClick={async () => {
                              try {
                                const created = await cloneForm(form.id, { accessToken: ctx.accessToken, tenantId: ctx.tenant?.id }, form.revision)
                                window.location.assign(`/hse/forms/builder?formId=${created.id}`)
                              } catch (cause) {
                                setError(cause instanceof JourneyApiError ? cause.message : "clone_failed")
                              }
                            }}
                          >
                            {t("Clone Revision")}
                          </button>
                        ) : null}
                        {canPublish && form.status === "draft" ? (
                          <button
                            type="button"
                            className="text-xs font-semibold text-[var(--sq-success-ink)] hover:underline"
                            onClick={async () => {
                              try {
                                await publishForm(form.id, { accessToken: ctx.accessToken, tenantId: ctx.tenant?.id }, form.revision)
                                ctx.reload()
                              } catch (cause) {
                                setError(cause instanceof JourneyApiError ? cause.message : "publish_failed")
                              }
                            }}
                          >
                            {t("Publish revision")}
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

      {dialogOpen ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" role="presentation" onClick={() => setDialogOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-form-title"
            className="w-full max-w-md rounded-[8px] border border-[var(--sq-border)] bg-white p-4 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="new-form-title" className="text-base font-semibold text-[var(--sq-ink-950)]">
              {t("New Form")}
            </h2>
            <div className="mt-3 space-y-3">
              <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
                {t("Form Code")} *
                <input
                  dir="ltr"
                  className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 font-mono text-sm"
                  value={code}
                  onChange={(event) => setCode(event.target.value.toUpperCase())}
                  placeholder="FRM-001"
                />
              </label>
              <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
                {t("Form Title (English)")} *
                <input className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" value={titleEn} onChange={(event) => setTitleEn(event.target.value)} />
              </label>
              <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
                {t("Form Title (Arabic)")}
                <input dir="rtl" className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" value={titleAr} onChange={(event) => setTitleAr(event.target.value)} />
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
                  if (!code.trim() || !titleEn.trim()) {
                    setError(t("Form code and English title are required."))
                    return
                  }
                  setSaving(true)
                  setError(null)
                  try {
                    const created = await createForm({ accessToken: ctx.accessToken, tenantId: ctx.tenant?.id }, {
                      code: code.trim().toUpperCase(),
                      titleEn: titleEn.trim(),
                      titleAr: titleAr.trim() || undefined,
                    })
                    window.location.assign(`/hse/forms/builder?formId=${created.id}`)
                  } catch (cause) {
                    if (cause instanceof JourneyApiError && cause.code === "code_taken") setError(t("That form code is already used."))
                    else setError(cause instanceof JourneyApiError ? cause.message : t("The form could not be created."))
                  } finally {
                    setSaving(false)
                  }
                }}
              >
                {saving ? t("Saving") : t("New Form")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
