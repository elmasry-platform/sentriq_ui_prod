"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { Suspense, useCallback, useEffect, useMemo, useState } from "react"
import { ArrowLeft, ChevronDown, ChevronUp, Copy, Plus, Trash2 } from "lucide-react"

import { Chip } from "@/components/sentriq/journey/Badges"
import { Code } from "@/components/sentriq/journey/Bdi"
import { JourneyShell, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { EmptyState, ErrorState, LoadingState } from "@/components/sentriq/states"
import {
  cloneForm,
  getForm,
  JourneyApiError,
  publishForm,
  saveForm,
  validateForm,
  type CompanyForm,
  type FormQuestion,
  type FormSection,
} from "@/lib/sentriq/journey/api"
import { useJourneyT } from "@/lib/sentriq/journey/i18n"
import { asSeverity, SEVERITY, SEVERITY_ORDER } from "@/lib/sentriq/journey/severity"

/** A severity value in the page's language, from the table that owns both words. */
function severityWord(value: string | null): string {
  const meta = value ? asSeverity(value) : null
  if (!meta) return value ?? "—"
  const arabic = typeof document !== "undefined" && document.documentElement.lang === "ar"
  return arabic ? SEVERITY[meta].ar : SEVERITY[meta].en
}

/**
 * S13 — Form builder (anchor screen 3).
 *
 * Three panes: a structure outline, the bilingual authoring canvas and a
 * progressive properties inspector, plus a separate field-worker preview that
 * renders the form the way the runner will. Reordering works by pointer and by
 * Alt+Up / Alt+Down. Publishing needs the publish capability; a persona without
 * it sees "Publish restricted" and the reason, and a published revision is never
 * edited in place — the screen sends you to clone instead.
 */
export default function FormBuilderPage() {
  return (
    <Suspense fallback={null}>
      <JourneyShell title="Form builder">
        {(ctx) => <BuilderScreen ctx={ctx} />}
      </JourneyShell>
    </Suspense>
  )
}

type Mode = "builder" | "settings" | "preview"

const FIELD_TYPES = ["yes_no", "single_choice", "multi_choice", "text", "number", "date", "photo", "repeating_group"] as const

function BuilderScreen({ ctx }: { ctx: JourneyContext }) {
  const t = useJourneyT()
  const search = useSearchParams()
  const formId = search?.get("formId") ?? ""
  const [form, setForm] = useState<CompanyForm | null>(null)
  const [sections, setSections] = useState<FormSection[]>([])
  const [titleEn, setTitleEn] = useState("")
  const [titleAr, setTitleAr] = useState("")
  const [summaryEn, setSummaryEn] = useState("")
  const [summaryAr, setSummaryAr] = useState("")
  const [mode, setMode] = useState<Mode>("builder")
  const [selected, setSelected] = useState<{ kind: "section" | "question"; sectionId: string; questionId?: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!formId) return
    let active = true
    setLoading(true)
    getForm(formId, { accessToken: ctx.accessToken, tenantId: ctx.tenant?.id })
      .then((result) => {
        if (!active) return
        setForm(result)
        setSections(result.sections ?? [])
        setTitleEn(result.titleEn)
        setTitleAr(result.titleAr ?? "")
        setSummaryEn(result.summaryEn ?? "")
        setSummaryAr(result.summaryAr ?? "")
      })
      .catch((cause) => {
        if (!active) return
        setError(cause instanceof JourneyApiError ? cause.message : "form_unavailable")
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [ctx.accessToken, ctx.tenant, formId])

  const canEdit = ctx.allows("manageForms")
  const canPublish = ctx.allows("publishForms")
  const published = form?.status === "published"

  const selectedQuestion = useMemo(() => {
    if (!selected || selected.kind !== "question" || !selected.questionId) return null
    const section = sections.find((entry) => entry.id === selected.sectionId)
    return section?.questions.find((question) => question.id === selected.questionId) ?? null
  }, [sections, selected])

  const selectedSection = useMemo(
    () => (selected ? sections.find((entry) => entry.id === selected.sectionId) ?? null : null),
    [sections, selected],
  )

  const updateQuestion = useCallback(
    (sectionId: string, questionId: string, patch: Partial<FormQuestion>) => {
      setSections((current) =>
        current.map((section) =>
          section.id === sectionId
            ? { ...section, questions: section.questions.map((question) => (question.id === questionId ? { ...question, ...patch } : question)) }
            : section,
        ),
      )
      setNotice(null)
    },
    [],
  )

  const updateSection = useCallback((sectionId: string, patch: Partial<FormSection>) => {
    setSections((current) => current.map((section) => (section.id === sectionId ? { ...section, ...patch } : section)))
    setNotice(null)
  }, [])

  /** Move a question inside its section, by pointer or Alt+Up / Alt+Down. */
  const moveQuestion = useCallback((sectionId: string, questionId: string, delta: number) => {
    setSections((current) =>
      current.map((section) => {
        if (section.id !== sectionId) return section
        const index = section.questions.findIndex((question) => question.id === questionId)
        const target = index + delta
        if (index < 0 || target < 0 || target >= section.questions.length) return section
        const next = [...section.questions]
        const [moved] = next.splice(index, 1)
        next.splice(target, 0, moved)
        return { ...section, questions: next }
      }),
    )
    setNotice(null)
  }, [])

  async function save(publish = false) {
    if (!form) return
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const check = await validateForm({ accessToken: ctx.accessToken, tenantId: ctx.tenant?.id }, { titleEn: titleEn.trim(), titleAr: titleAr.trim() || titleEn.trim(), sections })
      if (!check.valid) {
        setError(check.errors[0]?.messageEn ?? t("The form has validation errors."))
        return
      }
      await saveForm(form.id, { accessToken: ctx.accessToken, tenantId: ctx.tenant?.id }, {
        titleEn: titleEn.trim(),
        titleAr: titleAr.trim() || titleEn.trim(),
        category: form.category ?? "inspection",
        expectedRevision: form.revision,
        sections,
      })
      if (publish) {
        await publishForm(form.id, { accessToken: ctx.accessToken, tenantId: ctx.tenant?.id }, form.revision)
      }
      setNotice(publish ? t("Revision published") : t("Saved"))
      ctx.reload()
    } catch (cause) {
      if (cause instanceof JourneyApiError && cause.code === "published_immutable") {
        setError(t("This revision is published and cannot be edited. Clone it to make changes."))
      } else if (cause instanceof JourneyApiError && cause.code === "stale_revision") {
        setError(t("This form changed while you were editing it. Reload before saving again."))
      } else {
        setError(cause instanceof JourneyApiError ? cause.message : t("The form could not be saved."))
      }
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <LoadingState label={t("Loading")} />
  if (error && !form) return <ErrorState title={t("The form could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} />
  if (!form) {
    return (
      <EmptyState
        title={t("Form not found")}
        hint={t("The form may have been removed or belongs to another company.")}
        action={
          <Link className="sq-btn-secondary" href="/hse/forms">
            {t("Company Forms")}
          </Link>
        }
      />
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link href="/hse/forms" className="mb-1 inline-flex items-center gap-1 text-xs font-semibold text-[var(--sq-blue-700)] hover:underline">
            <ArrowLeft className="sq-rtl-mirror h-3.5 w-3.5" aria-hidden="true" />
            {t("Company Forms")}
          </Link>
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[var(--sq-ink-950)]">
            {titleEn}
            <Code>{form.code}</Code>
            <Chip>
              {t(published ? "Published" : "Draft")} · Rev {form.revision}
            </Chip>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label={t("Authoring canvas — English primary with bilingual Arabic labels")} className="flex items-center gap-1 rounded-[6px] border border-[var(--sq-border)] bg-white p-1">
            {(["builder", "settings", "preview"] as Mode[]).map((value) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={mode === value}
                className={`rounded-[4px] px-2.5 py-1 text-xs font-semibold ${mode === value ? "bg-[var(--sq-navy-900)] text-white" : "text-[var(--sq-ink-700)] hover:bg-[var(--sq-surface-subtle)]"}`}
                onClick={() => setMode(value)}
              >
                {t(value === "builder" ? "Builder" : value === "settings" ? "Settings" : "Field worker preview")}
              </button>
            ))}
          </div>
          {published ? (
            <Chip>{t("Published")}</Chip>
          ) : (
            <button
              type="button"
              className="sq-btn-primary"
              disabled={!canPublish || saving || !canEdit}
              onClick={() => save(true)}
              title={!canPublish ? t("Publish permission denied in delegated envelope") : undefined}
            >
              {canPublish ? t("Publish revision") : t("Publish restricted")}
            </button>
          )}
          <button
            type="button"
            className="sq-btn-secondary"
            disabled={saving}
            onClick={() => save(false)}
          >
            {saving ? t("Saving") : t("Save Progress")}
          </button>
          <button
            type="button"
            className="sq-btn-secondary"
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
        </div>
      </div>

      {!canPublish ? (
        <p className="rounded-[5px] border border-[var(--sq-warning-border)] bg-[var(--sq-warning-bg)] px-2 py-1.5 text-[11px] text-[var(--sq-warning-ink)]">
          {t("Publish permission denied in delegated envelope")}
        </p>
      ) : null}
      {notice ? <p className="text-xs font-semibold text-[var(--sq-success-ink)]">{notice}</p> : null}
      {error ? <p className="text-xs text-[var(--sq-critical-ink)]">{error}</p> : null}

      {mode === "settings" ? (
        <section className="sq-panel max-w-2xl p-4">
          <h2 className="text-sm font-semibold text-[var(--sq-ink-950)]">{t("Settings")}</h2>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
              {t("Form Title (English)")}
              <input className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" value={titleEn} onChange={(event) => setTitleEn(event.target.value)} disabled={published} />
            </label>
            <label className="block text-xs font-semibold text-[var(--sq-ink-700)]">
              {t("Form Title (Arabic)")}
              <input dir="rtl" className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" value={titleAr} onChange={(event) => setTitleAr(event.target.value)} disabled={published} />
            </label>
            <label className="block text-xs font-semibold text-[var(--sq-ink-700)] sm:col-span-2">
              {t("Summary")}
              <textarea className="mt-1 w-full rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-1.5 text-sm" rows={2} value={summaryEn} onChange={(event) => setSummaryEn(event.target.value)} disabled={published} />
            </label>
          </div>
        </section>
      ) : mode === "preview" ? (
        <section className="mx-auto max-w-2xl space-y-3">
          <p className="rounded-[5px] border border-[var(--sq-info-border)] bg-[var(--sq-info-bg)] px-2 py-1.5 text-[11px] text-[var(--sq-info-ink)]">
            {t("Field worker preview")}
          </p>
          {sections.map((section) => (
            <div key={section.id} className="sq-panel p-3">
              <h3 className="text-sm font-semibold text-[var(--sq-ink-950)]">{section.titleEn}</h3>
              {section.descriptionEn ? <p className="text-xs text-[var(--sq-ink-600)]">{section.descriptionEn}</p> : null}
              <ul className="mt-2 space-y-2">
                {section.questions.map((question) => (
                  <li key={question.id} className="rounded-[5px] border border-[var(--sq-border)] p-2">
                    <p className="text-sm font-medium">
                      {question.promptEn} {question.required ? <span className="text-[var(--sq-critical-ink)]">*</span> : null}
                    </p>
                    {question.helpEn ? <p className="text-[11px] text-[var(--sq-ink-600)]">{question.helpEn}</p> : null}
                    <div className="mt-1.5">
                      {question.fieldType === "yes_no" ? (
                        <div className="flex gap-2">
                          <span className="min-h-[46px] flex-1 rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-2 text-center text-xs">{t("Yes — Compliant")}</span>
                          <span className="min-h-[46px] flex-1 rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-2 text-center text-xs">{t("No — Non-Compliant")}</span>
                        </div>
                      ) : question.fieldType === "single_choice" || question.fieldType === "multi_choice" ? (
                        <ul className="space-y-1">
                          {(question.options ?? []).map((option) => (
                            <li key={option} className="rounded-[5px] border border-[var(--sq-border)] px-2 py-1.5 text-xs">
                              {option}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <div className="min-h-[46px] rounded-[5px] border border-[var(--sq-border-strong)] px-2 py-2 text-xs text-[var(--sq-ink-500)]">
                          {question.fieldType.replaceAll("_", " ")}
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          <aside className="sq-panel h-fit p-2 lg:col-span-3">
            <p className="px-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--sq-ink-600)]">{t("Structure")}</p>
            <ul className="mt-1 space-y-1">
              {sections.map((section) => (
                <li key={section.id}>
                  <button
                    type="button"
                    className={`w-full rounded-[4px] px-1.5 py-1 text-start text-xs font-semibold ${selected?.sectionId === section.id && selected.kind === "section" ? "bg-[var(--sq-blue-50)] text-[var(--sq-blue-700)]" : "hover:bg-[var(--sq-surface-subtle)]"}`}
                    onClick={() => setSelected({ kind: "section", sectionId: section.id })}
                  >
                    <Code>{section.code}</Code> <span className="ms-1">{section.titleEn}</span>
                  </button>
                  <ul className="ms-3 border-s border-[var(--sq-border)] ps-2">
                    {section.questions.map((question) => (
                      <li key={question.id}>
                        <button
                          type="button"
                          className={`w-full rounded-[4px] px-1.5 py-0.5 text-start text-[11px] ${selected?.questionId === question.id ? "bg-[var(--sq-blue-50)] text-[var(--sq-blue-700)]" : "text-[var(--sq-ink-700)] hover:bg-[var(--sq-surface-subtle)]"}`}
                          onClick={() => setSelected({ kind: "question", sectionId: section.id, questionId: question.id })}
                        >
                          <Code>{question.code}</Code> <span className="ms-1">{question.promptEn.slice(0, 34)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
            {canEdit && !published ? (
              <button
                type="button"
                className="sq-btn-secondary mt-2 w-full"
                onClick={() => {
                  const index = sections.length + 1
                  const section: FormSection = {
                    id: `local-s-${index}-${Date.now()}`,
                    code: `S-${index}`,
                    titleEn: `Section ${index}`,
                    titleAr: `القسم ${index}`,
                    descriptionEn: null,
                    descriptionAr: null,
                    isRepeatingGroup: false,
                    questions: [],
                  }
                  setSections((current) => [...current, section])
                  setSelected({ kind: "section", sectionId: section.id })
                }}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {t("Add section")}
              </button>
            ) : null}
          </aside>

          <section className="lg:col-span-6">
            <div className="sq-panel p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--sq-ink-600)]">
                {t("Authoring canvas — English primary with bilingual Arabic labels")}
              </p>
              <div className="mt-2 space-y-3">
                {sections.map((section) => (
                  <article key={section.id} className="rounded-[6px] border border-[var(--sq-border)] p-2.5">
                    <header className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[var(--sq-ink-950)]">
                          <Code>{section.code}</Code> <span className="ms-1">{section.titleEn}</span>
                        </p>
                        <p dir="rtl" className="text-xs text-[var(--sq-ink-600)]">
                          {section.titleAr}
                        </p>
                      </div>
                      {canEdit && !published ? (
                        <div className="flex items-center gap-1">
                          <button type="button" className="rounded p-1 hover:bg-[var(--sq-surface-subtle)]" aria-label={t("Add question")} onClick={() => {
                            const index = section.questions.length + 1
                            const question: FormQuestion = {
                              id: `local-q-${section.id}-${index}-${Date.now()}`,
                              code: `${section.code}.${index}`,
                              promptEn: `Question ${index}`,
                              promptAr: `سؤال ${index}`,
                              helpEn: null,
                              helpAr: null,
                              fieldType: "yes_no",
                              required: true,
                              options: null,
                              optionsAr: null,
                              autoFlagOnUnsafe: false,
                              unsafeTriggerValue: "no",
                              defaultFindingSeverity: null,
                              evidenceRequiredOnFlag: false,
                              conditionalRule: null,
                              scoringWeight: null,
                              formulaExpression: null,
                            }
                            updateSection(section.id, { questions: [...section.questions, question] })
                            setSelected({ kind: "question", sectionId: section.id, questionId: question.id })
                          }}>
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button type="button" className="rounded p-1 hover:bg-[var(--sq-surface-subtle)]" aria-label={t("Delete section")} onClick={() => setSections((current) => current.filter((entry) => entry.id !== section.id))}>
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      ) : null}
                    </header>

                    <ul className="mt-2 space-y-1.5">
                      {section.questions.map((question) => (
                        <li
                          key={question.id}
                          tabIndex={0}
                          onKeyDown={(event) => {
                            if (!event.altKey) return
                            if (event.key === "ArrowUp") {
                              event.preventDefault()
                              moveQuestion(section.id, question.id, -1)
                            }
                            if (event.key === "ArrowDown") {
                              event.preventDefault()
                              moveQuestion(section.id, question.id, 1)
                            }
                          }}
                          className={`rounded-[5px] border p-2 ${selected?.questionId === question.id ? "border-[var(--sq-blue-600)]" : "border-[var(--sq-border)]"}`}
                          onClick={() => setSelected({ kind: "question", sectionId: section.id, questionId: question.id })}
                        >
                          <p className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--sq-ink-900)]">
                            <Code>{question.code}</Code>
                            {question.promptEn}
                            {question.required ? <span className="text-[var(--sq-critical-ink)]">*</span> : null}
                          </p>
                          <p dir="rtl" className="text-[11px] text-[var(--sq-ink-600)]">
                            {question.promptAr}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <Chip>{question.fieldType.replaceAll("_", " ")}</Chip>
                            {question.autoFlagOnUnsafe ? (
                              <span className="rounded-[3px] border border-[var(--sq-critical-border)] bg-[var(--sq-critical-bg)] px-1.5 text-[10px] font-semibold text-[var(--sq-critical-ink)]">
                                {t("Derives")} {severityWord(question.defaultFindingSeverity)} {t("Finding if unsafe")}
                              </span>
                            ) : null}
                            {question.conditionalRule ? (
                              <Chip>
                                {t("Condition:")} <Code>{question.conditionalRule.dependsOnQuestionCode}</Code>
                              </Chip>
                            ) : null}
                            {question.scoringWeight ? (
                              <Chip>
                                {t("Score weight:")} {question.scoringWeight} pts
                              </Chip>
                            ) : null}
                          </div>
                          {canEdit && !published ? (
                            <div className="mt-1 flex items-center gap-1">
                              <button type="button" className="rounded p-0.5 hover:bg-[var(--sq-surface-subtle)]" aria-label={t("Move up")} onClick={() => moveQuestion(section.id, question.id, -1)}>
                                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button type="button" className="rounded p-0.5 hover:bg-[var(--sq-surface-subtle)]" aria-label={t("Move down")} onClick={() => moveQuestion(section.id, question.id, 1)}>
                                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                className="rounded p-0.5 hover:bg-[var(--sq-surface-subtle)]"
                                aria-label={t("Duplicate")}
                                onClick={() =>
                                  updateSection(section.id, {
                                    questions: section.questions.flatMap((entry) =>
                                      entry.id === question.id
                                        ? [entry, { ...entry, id: `${entry.id}-copy-${Date.now()}`, code: `${entry.code}-copy` }]
                                        : [entry],
                                    ),
                                  })
                                }
                              >
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                className="rounded p-0.5 hover:bg-[var(--sq-surface-subtle)]"
                                aria-label={t("Delete question")}
                                onClick={() => updateSection(section.id, { questions: section.questions.filter((entry) => entry.id !== question.id) })}
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </article>
                ))}
              </div>
            </div>
          </section>

          <aside className="sq-panel h-fit p-3 lg:col-span-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--sq-ink-600)]">{t("Properties")}</p>
            {!selected ? (
              <p className="mt-2 text-xs text-[var(--sq-ink-600)]">{t("Select a section or a question to edit it.")}</p>
            ) : selected.kind === "section" && selectedSection ? (
              <div className="mt-2 space-y-2">
                <label className="block text-[11px] font-semibold text-[var(--sq-ink-700)]">
                  {t("Section code")}
                  <input className="mt-0.5 w-full rounded-[4px] border border-[var(--sq-border-strong)] px-1.5 py-1 text-xs" value={selectedSection.code} onChange={(event) => updateSection(selectedSection.id, { code: event.target.value })} disabled={published} />
                </label>
                <label className="block text-[11px] font-semibold text-[var(--sq-ink-700)]">
                  {t("Title (English)")}
                  <input className="mt-0.5 w-full rounded-[4px] border border-[var(--sq-border-strong)] px-1.5 py-1 text-xs" value={selectedSection.titleEn} onChange={(event) => updateSection(selectedSection.id, { titleEn: event.target.value })} disabled={published} />
                </label>
                <label className="block text-[11px] font-semibold text-[var(--sq-ink-700)]">
                  {t("Title (Arabic)")}
                  <input dir="rtl" className="mt-0.5 w-full rounded-[4px] border border-[var(--sq-border-strong)] px-1.5 py-1 text-xs" value={selectedSection.titleAr} onChange={(event) => updateSection(selectedSection.id, { titleAr: event.target.value })} disabled={published} />
                </label>
              </div>
            ) : selectedQuestion && selected ? (
              <div className="mt-2 space-y-2">
                <label className="block text-[11px] font-semibold text-[var(--sq-ink-700)]">
                  {t("Question code")}
                  <input className="mt-0.5 w-full rounded-[4px] border border-[var(--sq-border-strong)] px-1.5 py-1 font-mono text-xs" value={selectedQuestion.code} onChange={(event) => updateQuestion(selected.sectionId, selectedQuestion.id, { code: event.target.value })} disabled={published} />
                </label>
                <label className="block text-[11px] font-semibold text-[var(--sq-ink-700)]">
                  {t("Prompt (English)")}
                  <textarea className="mt-0.5 w-full rounded-[4px] border border-[var(--sq-border-strong)] px-1.5 py-1 text-xs" rows={2} value={selectedQuestion.promptEn} onChange={(event) => updateQuestion(selected.sectionId, selectedQuestion.id, { promptEn: event.target.value })} disabled={published} />
                </label>
                <label className="block text-[11px] font-semibold text-[var(--sq-ink-700)]">
                  {t("Prompt (Arabic)")}
                  <textarea dir="rtl" className="mt-0.5 w-full rounded-[4px] border border-[var(--sq-border-strong)] px-1.5 py-1 text-xs" rows={2} value={selectedQuestion.promptAr} onChange={(event) => updateQuestion(selected.sectionId, selectedQuestion.id, { promptAr: event.target.value })} disabled={published} />
                </label>
                <label className="block text-[11px] font-semibold text-[var(--sq-ink-700)]">
                  {t("Field type")}
                  <select className="mt-0.5 w-full rounded-[4px] border border-[var(--sq-border-strong)] px-1.5 py-1 text-xs" value={selectedQuestion.fieldType} onChange={(event) => updateQuestion(selected.sectionId, selectedQuestion.id, { fieldType: event.target.value })} disabled={published}>
                    {FIELD_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type.replaceAll("_", " ")}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--sq-ink-700)]">
                  <input type="checkbox" checked={selectedQuestion.required} onChange={(event) => updateQuestion(selected.sectionId, selectedQuestion.id, { required: event.target.checked })} disabled={published} />
                  {t("Required")}
                </label>
                {selectedQuestion.fieldType === "single_choice" || selectedQuestion.fieldType === "multi_choice" ? (
                  <label className="block text-[11px] font-semibold text-[var(--sq-ink-700)]">
                    {t("Options (one per line, EN)")}
                    <textarea
                      className="mt-0.5 w-full rounded-[4px] border border-[var(--sq-border-strong)] px-1.5 py-1 text-xs"
                      rows={3}
                      value={(selectedQuestion.options ?? []).join("\n")}
                      onChange={(event) => updateQuestion(selected.sectionId, selectedQuestion.id, { options: event.target.value.split("\n").filter((line) => line.trim() !== "") })}
                      disabled={published}
                    />
                  </label>
                ) : null}

                <fieldset className="rounded-[4px] border border-[var(--sq-border)] p-1.5">
                  <legend className="px-1 text-[10px] font-semibold uppercase text-[var(--sq-ink-600)]">{t("Finding trigger")}</legend>
                  <label className="flex items-center gap-1.5 text-[11px] text-[var(--sq-ink-700)]">
                    <input type="checkbox" checked={selectedQuestion.autoFlagOnUnsafe} onChange={(event) => updateQuestion(selected.sectionId, selectedQuestion.id, { autoFlagOnUnsafe: event.target.checked })} disabled={published} />
                    {t("Derives Finding if unsafe")}
                  </label>
                  {selectedQuestion.autoFlagOnUnsafe ? (
                    <label className="mt-1 block text-[11px] font-semibold text-[var(--sq-ink-700)]">
                      {t("Default severity")}
                      <select
                        className="mt-0.5 w-full rounded-[4px] border border-[var(--sq-border-strong)] px-1.5 py-1 text-xs"
                        value={selectedQuestion.defaultFindingSeverity ?? "medium"}
                        onChange={(event) => updateQuestion(selected.sectionId, selectedQuestion.id, { defaultFindingSeverity: event.target.value })}
                        disabled={published}
                      >
                        {SEVERITY_ORDER.map((value) => (
                          <option key={value} value={value}>
                            {value}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                </fieldset>

                <fieldset className="rounded-[4px] border border-[var(--sq-border)] p-1.5">
                  <legend className="px-1 text-[10px] font-semibold uppercase text-[var(--sq-ink-600)]">{t("Conditional logic")}</legend>
                  <label className="block text-[11px] font-semibold text-[var(--sq-ink-700)]">
                    {t("Depends on question code")}
                    <input
                      className="mt-0.5 w-full rounded-[4px] border border-[var(--sq-border-strong)] px-1.5 py-1 font-mono text-xs"
                      value={selectedQuestion.conditionalRule?.dependsOnQuestionCode ?? ""}
                      onChange={(event) =>
                        updateQuestion(selected.sectionId, selectedQuestion.id, {
                          conditionalRule: event.target.value
                            ? {
                                dependsOnQuestionCode: event.target.value,
                                operator: selectedQuestion.conditionalRule?.operator ?? "equals",
                                value: selectedQuestion.conditionalRule?.value ?? "no",
                                effect: selectedQuestion.conditionalRule?.effect ?? "show",
                              }
                            : null,
                        })
                      }
                      disabled={published}
                    />
                  </label>
                </fieldset>

                <label className="block text-[11px] font-semibold text-[var(--sq-ink-700)]">
                  {t("Score weight")}
                  <input
                    type="number"
                    className="mt-0.5 w-full rounded-[4px] border border-[var(--sq-border-strong)] px-1.5 py-1 text-xs sq-tabular"
                    value={selectedQuestion.scoringWeight ?? ""}
                    onChange={(event) => updateQuestion(selected.sectionId, selectedQuestion.id, { scoringWeight: event.target.value === "" ? null : Number(event.target.value) })}
                    disabled={published}
                  />
                </label>
              </div>
            ) : null}
          </aside>
        </div>
      )}
    </div>
  )
}
