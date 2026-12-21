"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { Suspense, useEffect, useState } from "react"
import { ArrowLeft } from "lucide-react"

import { Code } from "@/components/sentriq/journey/Bdi"
import { JourneyShell, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { EmptyState, ErrorState, LoadingState } from "@/components/sentriq/states"
import { getLibraryTemplate, JourneyApiError, type LibraryTemplate } from "@/lib/sentriq/journey/api"
import { useJourneyT } from "@/lib/sentriq/journey/i18n"

/**
 * S11 — Public template detail.
 *
 * Read-only: every section and question exactly as the template ships, with the
 * governance notice repeated, and one primary action that copies it into the
 * company library as an independent draft.
 */
export default function TemplateDetailPage() {
  return (
    <Suspense fallback={null}>
      <JourneyShell title="Template preview">
        {(ctx) => <TemplateScreen ctx={ctx} />}
      </JourneyShell>
    </Suspense>
  )
}

interface TemplateSection {
  code?: string
  titleEn: string
  titleAr?: string | null
  descriptionEn?: string | null
  questions: Array<{
    code: string
    promptEn: string
    promptAr?: string | null
    helpEn?: string | null
    fieldType: string
    required: boolean
    options?: string[] | null
    autoFlagOnUnsafe?: boolean
    defaultFindingSeverity?: string | null
  }>
}

interface TemplateDetail extends LibraryTemplate {
  sections: TemplateSection[]
}

function TemplateScreen({ ctx }: { ctx: JourneyContext }) {
  const t = useJourneyT()
  const search = useSearchParams()
  const templateId = search?.get("templateId") ?? ""
  const [template, setTemplate] = useState<TemplateDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!templateId) return
    let active = true
    setLoading(true)
    setNotFound(false)
    getLibraryTemplate(templateId, { accessToken: ctx.accessToken, tenantId: ctx.tenant?.id })
      .then((result) => active && setTemplate(result as TemplateDetail))
      .catch((cause) => {
        if (!active) return
        if (cause instanceof JourneyApiError && cause.status === 404) setNotFound(true)
        else setError(cause instanceof JourneyApiError ? cause.message : "template_unavailable")
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [ctx.accessToken, ctx.tenant, templateId])

  if (loading) return <LoadingState label={t("Loading")} />
  if (notFound) {
    return (
      <EmptyState
        title={t("Template not found")}
        hint={t("The template may have been retired.")}
        action={
          <Link className="sq-btn-secondary" href="/hse/library">
            {t("Back to Forms Library")}
          </Link>
        }
      />
    )
  }
  if (error || !template) return <ErrorState title={t("The template could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} />

  return (
    <div className="space-y-4">
      <div>
        <Link href="/hse/library" className="mb-1 inline-flex items-center gap-1 text-xs font-semibold text-[var(--sq-blue-700)] hover:underline">
          <ArrowLeft className="sq-rtl-mirror h-3.5 w-3.5" aria-hidden="true" />
          {t("Back to Forms Library")}
        </Link>
        <h2 className="text-lg font-semibold text-[var(--sq-ink-950)]">{template.titleEn}</h2>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--sq-ink-600)]">
          <Code>{template.code}</Code>
          <span>v{template.version}</span>
          <span>· {t("Public Read-Only Starter")}</span>
        </p>
        <p className="mt-1 text-sm text-[var(--sq-ink-700)]">{template.summaryEn}</p>
      </div>

      <p className="rounded-[6px] border border-[var(--sq-warning-border)] bg-[var(--sq-warning-bg)] p-3 text-xs text-[var(--sq-ink-800)]">
        {t("Illustrative starter template — not an official OSHA publication. Copying creates an independent Draft in your company library with remapped section/question IDs for technical HSE review.")}
      </p>

      <div className="space-y-3">
        {template.sections.map((section, index) => (
          <section key={section.code ?? index} className="sq-panel p-3">
            <h3 className="text-sm font-semibold text-[var(--sq-ink-950)]">
              {section.code ? <Code>{section.code}</Code> : null} <span className="ms-1">{section.titleEn}</span>
            </h3>
            {section.descriptionEn ? <p className="mt-0.5 text-xs text-[var(--sq-ink-600)]">{section.descriptionEn}</p> : null}
            <ul className="mt-2 space-y-1.5">
              {section.questions.map((question) => (
                <li key={question.code} className="rounded-[5px] border border-[var(--sq-border)] p-2">
                  <p className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--sq-ink-900)]">
                    <Code>{question.code}</Code>
                    {question.promptEn}
                    {question.required ? <span className="text-[var(--sq-critical-ink)]">*</span> : null}
                  </p>
                  {question.helpEn ? <p className="mt-0.5 text-[11px] text-[var(--sq-ink-600)]">{question.helpEn}</p> : null}
                  <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--sq-ink-600)]">
                    <span>{question.fieldType.replaceAll("_", " ")}</span>
                    {question.options && question.options.length > 0 ? <span>· {question.options.join(" / ")}</span> : null}
                    {question.autoFlagOnUnsafe ? (
                      <span className="font-semibold text-[var(--sq-critical-ink)]">
                        · {t("Derives Finding if unsafe")} ({question.defaultFindingSeverity ?? "—"})
                      </span>
                    ) : null}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          className="sq-btn-primary"
          disabled={!ctx.allows("manageForms")}
          onClick={async () => {
            const api = await import("@/lib/sentriq/journey/api")
            try {
              await api.copyTemplateToCompany({ accessToken: ctx.accessToken, tenantId: ctx.tenant?.id }, { templateId: template.id })
              window.location.assign("/hse/forms")
            } catch {
              setError("copy_failed")
            }
          }}
        >
          {t("Copy to My Company")}
        </button>
      </div>
    </div>
  )
}
