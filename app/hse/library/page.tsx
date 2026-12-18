"use client"

import Link from "next/link"
import { useEffect, useState } from "react"

import { Chip } from "@/components/sentriq/journey/Badges"
import { Code } from "@/components/sentriq/journey/Bdi"
import { JourneyShell, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { EmptyState, ErrorState, LoadingState } from "@/components/sentriq/states"
import {
  JourneyApiError,
  listLibraryTemplates,
  type LibraryTemplate,
} from "@/lib/sentriq/journey/api"
import { useJourneyT } from "@/lib/sentriq/journey/i18n"

/**
 * S10 — Global public forms library.
 *
 * Five curated starter templates with a mandatory governance notice: they are
 * technical starting points, not an official OSHA publication, and copying one
 * creates an independent draft in the company's own library.
 */
export default function FormsLibraryPage() {
  return (
    <JourneyShell
      title="Global Public Forms Library"
      subtitle="Browse structured HSE starter templates and copy them non-destructively into your company forms library."
    >
      {(ctx) => <LibraryScreen ctx={ctx} />}
    </JourneyShell>
  )
}

function LibraryScreen({ ctx }: { ctx: JourneyContext }) {
  const t = useJourneyT()
  const [templates, setTemplates] = useState<LibraryTemplate[]>([])
  const [query, setQuery] = useState("")
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [copied, setCopied] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    // GET /v1/library/templates declares only `category`: the API answers 400 validation_failed for an unknown query
    // parameter (whitelist + forbidNonWhitelisted), and sending limit=100 made this screen fail on every load.
    listLibraryTemplates({ accessToken: ctx.accessToken, tenantId: ctx.tenant?.id })
      .then((page) => active && setTemplates(page.items ?? []))
      .catch((cause) => {
        if (!active) return
        setError(cause instanceof JourneyApiError ? cause.message : "library_unavailable")
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [ctx.accessToken, ctx.tenant, ctx.reload])

  const canCopy = ctx.allows("manageForms")
  const shown = templates.filter((template) => {
    const needle = query.trim().toLowerCase()
    if (!needle) return true
    return [template.titleEn, template.code, template.category, template.summaryEn].some((value) => value.toLowerCase().includes(needle))
  })

  if (loading) return <LoadingState label={t("Loading")} />

  return (
    <div className="space-y-4">
      <section className="rounded-[6px] border border-[var(--sq-warning-border)] bg-[var(--sq-warning-bg)] p-3">
        <p className="text-xs font-semibold text-[var(--sq-warning-ink)]">{t("Template Technical & Regulatory Governance Notice")}</p>
        <p className="mt-1 text-xs text-[var(--sq-ink-800)]">
          {t("These five starter templates are illustrative SENTRIQ checklists — they are NOT an official OSHA publication or regulatory compliance certificate. All checklist content must be reviewed by qualified HSE personnel and validated against applicable local law before production release.")}
        </p>
      </section>

      <input
        type="search"
        className="w-72 rounded-[5px] border border-[var(--sq-border-strong)] bg-[var(--sq-surface)] px-2 py-1.5 text-sm"
        placeholder={t("Search starter templates...")}
        aria-label={t("Search starter templates...")}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />

      {error ? (
        <ErrorState title={t("The forms library could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} />
      ) : shown.length === 0 ? (
        <EmptyState title={t("No template matches this search")} hint={t("Clear the search to see every starter template.")} />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((template) => (
            <article key={template.id} className="sq-panel flex flex-col p-3">
              <header className="flex items-start justify-between gap-2">
                <h2 className="text-sm font-semibold text-[var(--sq-ink-950)]">{template.titleEn}</h2>
                <Chip>
                  <Code>{template.code}</Code>
                </Chip>
              </header>
              <p className="mt-1 text-xs text-[var(--sq-ink-700)]">{template.summaryEn}</p>
              <p className="mt-2 text-[11px] text-[var(--sq-ink-600)]">
                {template.sectionCount} {t("sections")} · {template.questionCount} {t("questions")} · v{template.version}
              </p>
              {template.typicalUsersEn ? (
                <p className="mt-1 text-[11px] text-[var(--sq-ink-600)]">
                  {t("Typical users:")} {template.typicalUsersEn}
                </p>
              ) : null}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Link className="sq-btn-secondary" href={`/hse/library/detail?templateId=${template.id}`}>
                  {t("Preview Template")}
                </Link>
                <button
                  type="button"
                  className="sq-btn-primary"
                  disabled={!canCopy || busy === template.id}
                  onClick={async () => {
                    setBusy(template.id)
                    setCopied(null)
                    try {
                      const api = await import("@/lib/sentriq/journey/api")
                      const created = await api.copyTemplateToCompany({ accessToken: ctx.accessToken, tenantId: ctx.tenant?.id }, { templateId: template.id })
                      setCopied(created.id)
                      ctx.reload()
                    } catch (cause) {
                      setError(cause instanceof JourneyApiError ? cause.message : t("The template could not be copied."))
                    } finally {
                      setBusy(null)
                    }
                  }}
                >
                  {t("Copy to Company Library")}
                </button>
              </div>
              {!canCopy ? <p className="mt-1 text-[11px] text-[var(--sq-ink-600)]">{t("Your access envelope does not allow creating forms.")}</p> : null}
              {copied === template.id ? (
                <p className="mt-1 text-[11px] text-[var(--sq-success-ink)]">{t("A draft copy was created in Company Forms.")}</p>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
