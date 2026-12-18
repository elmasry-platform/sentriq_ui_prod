"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { Suspense, useCallback, useEffect, useMemo, useState } from "react"
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  ChevronDown,
  ChevronUp,
  Copy,
  GitBranch,
  Plus,
  Search,
  Trash2,
} from "lucide-react"

import { FieldDevicePreview } from "@/components/sentriq/journey/FieldDevicePreview"
import { JourneyShell, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { EmptyState, ErrorState, LoadingState } from "@/components/sentriq/states"
import {
  cloneForm,
  getForm,
  JourneyApiError,
  publishForm,
  questionChoices,
  saveForm,
  validateForm,
  type CompanyForm,
  type FormQuestion,
  type FormSection,
} from "@/lib/sentriq/journey/api"
import { canonicalFieldType, choicesFor, defaultChoices, isChoiceType, JOURNEY_FIELD_TYPES, MIN_CHOICES } from "@/lib/sentriq/journey/field-types"
import { useJourneyLang, useJourneyT } from "@/lib/sentriq/journey/i18n"
import { asSeverity, SEVERITY, SEVERITY_ORDER } from "@/lib/sentriq/journey/severity"
import { formatEnumLabel } from "@/lib/sentriq/journey/elite-format"

function severityWord(value: string | null, lang: "en" | "ar"): string {
  const meta = value ? asSeverity(value) : null
  if (!meta) return value ?? "—"
  return lang === "ar" ? SEVERITY[meta].ar : SEVERITY[meta].en
}

export default function FormBuilderPage() {
  return (
    <Suspense fallback={null}>
      <JourneyShell title="Form builder" hidePageHeading fullBleed>
        {(ctx) => <BuilderScreen ctx={ctx} />}
      </JourneyShell>
    </Suspense>
  )
}

type Mode = "builder" | "settings" | "preview"

/** The types the builder offers: exactly the ones the database will accept for a question. */
const FIELD_TYPES = JOURNEY_FIELD_TYPES

function BuilderScreen({ ctx }: { ctx: JourneyContext }) {
  const t = useJourneyT()
  const lang = useJourneyLang()
  const search = useSearchParams()
  const formId = search?.get("formId") ?? ""
  const [form, setForm] = useState<CompanyForm | null>(null)
  const [sections, setSections] = useState<FormSection[]>([])
  const [titleEn, setTitleEn] = useState("")
  const [titleAr, setTitleAr] = useState("")
  const [summaryEn, setSummaryEn] = useState("")
  const [mode, setMode] = useState<Mode>("builder")
  const [rightPane, setRightPane] = useState<"inspector" | "device">("inspector")
  const [searchQuery, setSearchQuery] = useState("")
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
        // A saved select comes back with the type the definition stores and, when the mapper did not
        // carry them, its choices read out of the stored definition; canonicalising both here means
        // the editor always shows what the author actually wrote.
        const loadedSections = (result.sections ?? []).map((section) => ({
          ...section,
          questions: (section.questions ?? []).map((question) => {
            const fieldType = canonicalFieldType(question.fieldType)
            const choices = isChoiceType(fieldType) ? questionChoices(question, result.definition) : null
            return choices ? { ...question, fieldType, options: choices.options, optionsAr: choices.optionsAr } : { ...question, fieldType }
          }),
        }))
        setSections(loadedSections)
        setTitleEn(result.titleEn)
        setTitleAr(result.titleAr ?? "")
        setSummaryEn(result.summaryEn ?? "")
        if (loadedSections[0]?.questions[0]) {
          setSelected({ kind: "question", sectionId: loadedSections[0].id, questionId: loadedSections[0].questions[0].id })
        } else if (loadedSections[0]) {
          setSelected({ kind: "section", sectionId: loadedSections[0].id })
        }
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
    () => (selected ? sections.find((entry) => entry.id === selected.sectionId) ?? null : sections[0] ?? null),
    [sections, selected],
  )

  const totalFields = useMemo(() => sections.reduce((sum, s) => sum + s.questions.length, 0), [sections])
  const logicRules = useMemo(
    () => sections.reduce((sum, s) => sum + s.questions.filter((q) => q.autoFlagOnUnsafe || Boolean(q.conditionalRule)).length, 0),
    [sections],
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

  /**
   * One option row of a select question. The two labels are edited independently and the arrays stay
   * aligned by position, so an Arabic label can never drift onto a different option than its English.
   */
  const setChoiceLabel = useCallback((sectionId: string, questionId: string, index: number, patch: { en?: string; ar?: string }) => {
    setSections((current) =>
      current.map((section) => {
        if (section.id !== sectionId) return section
        return {
          ...section,
          questions: section.questions.map((question) => {
            if (question.id !== questionId) return question
            const options = [...(question.options ?? [])]
            const optionsAr = [...(question.optionsAr ?? [])]
            while (options.length <= index) options.push("")
            while (optionsAr.length <= index) optionsAr.push("")
            if (patch.en !== undefined) options[index] = patch.en
            if (patch.ar !== undefined) optionsAr[index] = patch.ar
            return { ...question, options, optionsAr }
          }),
        }
      }),
    )
    setNotice(null)
  }, [])

  const addChoice = useCallback((sectionId: string, questionId: string) => {
    setSections((current) =>
      current.map((section) =>
        section.id === sectionId
          ? {
              ...section,
              questions: section.questions.map((question) =>
                question.id === questionId
                  ? { ...question, options: [...(question.options ?? []), ""], optionsAr: [...(question.optionsAr ?? []), ""] }
                  : question,
              ),
            }
          : section,
      ),
    )
    setNotice(null)
  }, [])

  const removeChoice = useCallback((sectionId: string, questionId: string, index: number) => {
    setSections((current) =>
      current.map((section) =>
        section.id === sectionId
          ? {
              ...section,
              questions: section.questions.map((question) =>
                question.id === questionId
                  ? {
                      ...question,
                      options: (question.options ?? []).filter((_, position) => position !== index),
                      optionsAr: (question.optionsAr ?? []).filter((_, position) => position !== index),
                    }
                  : question,
              ),
            }
          : section,
      ),
    )
    setNotice(null)
  }, [])

  /** Switching a question to a choice type seeds two options, the fewest the database will accept. */
  const changeFieldType = useCallback((sectionId: string, questionId: string, nextType: string) => {
    setSections((current) =>
      current.map((section) =>
        section.id === sectionId
          ? {
              ...section,
              questions: section.questions.map((question) => {
                if (question.id !== questionId) return question
                if (!isChoiceType(nextType) || (question.options ?? []).length > 0) return { ...question, fieldType: nextType }
                const seeded = defaultChoices()
                return { ...question, fieldType: nextType, options: seeded.map((choice) => choice.en), optionsAr: seeded.map((choice) => choice.ar) }
              }),
            }
          : section,
      ),
    )
    setNotice(null)
  }, [])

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
      // A select with fewer than two labelled options is refused by the database; say so here, on the
      // question the author can see, instead of surfacing a validation code from the server.
      const choiceProblem = sections
        .flatMap((section) => section.questions)
        .find((question) => isChoiceType(question.fieldType) && choicesFor(question.options, question.optionsAr).length < MIN_CHOICES)
      if (choiceProblem) {
        setError(t("A choice question needs at least two options."))
        return
      }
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

  const addQuestionToSection = (section: FormSection) => {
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
    setRightPane("inspector")
  }

  if (loading) return <div className="p-6"><LoadingState label={t("Loading")} /></div>
  if (error && !form) return <div className="p-6"><ErrorState title={t("The form could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} /></div>
  if (!form) {
    return (
      <div className="p-6">
        <EmptyState
          title={t("Form not found")}
          hint={t("The form may have been removed or belongs to another company.")}
          action={<Link className="sq-btn-secondary" href="/hse/forms">{t("Company Forms")}</Link>}
        />
      </div>
    )
  }

  return (
    <div className="w-full">
      {/* Warm Paper Studio Top Bar */}
      <div className="border-b border-[#DDD7CA] bg-[#FAF8F4] px-4 py-2.5 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/hse/forms"
              className="inline-flex h-8 items-center gap-1.5 rounded-[5px] border border-[#C9C1B2] bg-[#FAF8F4] px-2.5 text-[12px] font-medium text-[#14171D] hover:bg-[#ECE8DF]"
            >
              <ArrowLeft className="sq-rtl-mirror h-3.5 w-3.5" aria-hidden="true" />
              <span>{t("Company Forms")}</span>
            </Link>
            <div className="min-w-0">
              <p className="truncate text-[14.5px] font-semibold text-[#14171D]">{titleEn}</p>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px]">
                <span className="rounded-[4px] border border-[#DDD7CA] bg-[#F5F2EB] px-1.5 py-0.5 font-mono font-medium text-[#3D424D]">
                  <bdi dir="ltr">{form.code} · REV {form.revision}</bdi>
                </span>
                <span className={`font-medium ${published ? "text-[#0F5D47]" : "text-[#925B0D]"}`}>
                  ● {t(published ? "Published" : "Draft")}
                </span>
              </div>
            </div>
          </div>

          <div role="tablist" aria-label={t("Authoring canvas — English primary with bilingual Arabic labels")} className="flex items-center rounded-[5px] border border-[#DDD7CA] bg-[#F2EFE8] p-0.5">
            {(["builder", "settings", "preview"] as Mode[]).map((value) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={mode === value}
                className={`inline-flex h-7 items-center gap-1.5 rounded-[4px] px-3 text-[12px] font-medium transition-colors ${
                  mode === value ? "bg-[#14171D] text-[#FAF8F4]!" : "text-[#5B564D] hover:text-[#14171D]"
                }`}
                onClick={() => setMode(value)}
              >
                {mode === value ? <span className="h-1.5 w-1.5 rounded-full bg-[#D9461F]" /> : null}
                <span>{t(value === "builder" ? "Builder" : value === "settings" ? "Settings" : "Field worker preview")}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => save(false)}
              className="inline-flex h-8 items-center rounded-[5px] border border-[#C9C1B2] bg-[#FAF8F4] px-3 text-[12px] font-medium text-[#14171D] hover:bg-[#ECE8DF] disabled:opacity-50"
            >
              {saving ? t("Saving") : t("Save Progress")}
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  const created = await cloneForm(form.id, { accessToken: ctx.accessToken, tenantId: ctx.tenant?.id }, form.revision)
                  window.location.assign(`/hse/forms/builder?formId=${created.id}`)
                } catch (cause) {
                  setError(cause instanceof JourneyApiError ? cause.message : "clone_failed")
                }
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-[5px] border border-[#C9C1B2] bg-[#FAF8F4] px-3 text-[12px] font-medium text-[#14171D] hover:bg-[#ECE8DF]"
            >
              <GitBranch className="h-3.5 w-3.5 text-[#5B564D]" aria-hidden="true" />
              <span>{t("Clone Revision")}</span>
            </button>
            {!published ? (
              <button
                type="button"
                disabled={!canPublish || saving || !canEdit}
                onClick={() => save(true)}
                title={!canPublish ? t("Publish permission denied in delegated envelope") : undefined}
                className="inline-flex h-8 items-center rounded-[5px] bg-[#D9461F] px-3 text-[12px] font-medium text-white! hover:bg-[#B83817] disabled:opacity-45"
              >
                {canPublish ? t("Publish revision") : t("Publish restricted")}
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {!canPublish ? (
        <p className="border-b border-[#E7CFA1] bg-[#FBF1DF] px-5 py-2 text-[11.5px] font-medium text-[#925B0D]">
          {t("Publish permission denied in delegated envelope")}
        </p>
      ) : null}
      {notice ? <p className="border-b border-[#B6E0D1] bg-[#E4F4EE] px-5 py-2 text-[12px] font-semibold text-[#0F5D47]">{notice}</p> : null}
      {error ? <p className="border-b border-[#F2C3B5] bg-[#FCEAE4] px-5 py-2 text-[12px] font-semibold text-[#B53717]">{error}</p> : null}

      {mode === "settings" ? (
        <section className="mx-auto my-6 max-w-2xl rounded-[10px] border border-[#DDD7CA] bg-[#FAF8F4] p-6">
          <h2 className="text-[14px] font-bold uppercase tracking-[0.08em] text-[#13161B]">{t("Settings")}</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block text-[12px] font-semibold text-[#374151]">
              {t("Form Title (English)")}
              <input className="sq-input mt-1" value={titleEn} onChange={(event) => setTitleEn(event.target.value)} disabled={published} />
            </label>
            <label className="block text-[12px] font-semibold text-[#374151]">
              {t("Form Title (Arabic)")}
              <input dir="rtl" className="sq-input mt-1" value={titleAr} onChange={(event) => setTitleAr(event.target.value)} disabled={published} />
            </label>
            <label className="block text-[12px] font-semibold text-[#374151] sm:col-span-2">
              {t("Summary")}
              <textarea className="sq-input mt-1" rows={3} value={summaryEn} onChange={(event) => setSummaryEn(event.target.value)} disabled={published} />
            </label>
          </div>
        </section>
      ) : mode === "preview" ? (
        <section className="mx-auto my-6 max-w-2xl space-y-4 px-4">
          {sections.map((section) => (
            <div key={section.id} className="rounded-[10px] border border-[#DDD7CA] bg-[#FAF8F4] p-5">
              <h3 className="text-[15px] font-semibold text-[#13161B]">{section.titleEn}</h3>
              {section.descriptionEn ? <p className="text-[12.5px] text-[#6B7280]">{section.descriptionEn}</p> : null}
              <ul className="list-none m-0 p-0 mt-3 space-y-2.5">
                {section.questions.map((question) => (
                  <li key={question.id} className="list-none m-0 rounded-[7px] border border-[#EAE5DA] bg-[#F6F3EC] p-3">
                    <p className="text-[13.5px] font-medium text-[#13161B]">
                      {question.promptEn} {question.required ? <span className="text-[#D9461F]">*</span> : null}
                    </p>
                    <div className="mt-2">
                      {isChoiceType(question.fieldType) ? (
                        <ul className="space-y-1.5">
                          {choicesFor(question.options, question.optionsAr).map((choice, position) => (
                            <li key={position} className="flex items-center gap-2 rounded-[6px] border border-[#DDD7CA] bg-[#FAF8F4] px-3 py-2 text-[12px] text-[#13161B]">
                              <span className={`h-3 w-3 shrink-0 border border-[#8A8375] ${canonicalFieldType(question.fieldType) === "single_select" ? "rounded-full" : "rounded-[2px]"}`} aria-hidden="true" />
                              <bdi>{choice.en || choice.ar}</bdi>
                            </li>
                          ))}
                        </ul>
                      ) : question.fieldType === "yes_no" ? (
                        <div className="flex gap-2">
                          <span className="flex-1 rounded-[6px] border border-[#C9C1B0] bg-[#FAF8F4] px-3 py-2 text-center text-[12px] font-semibold text-[#13161B]">{t("Yes — Compliant")}</span>
                          <span className="flex-1 rounded-[6px] border border-[#D9461F] bg-[#FCEAE4] px-3 py-2 text-center text-[12px] font-semibold text-[#B53717]">{t("No — Non-Compliant")}</span>
                        </div>
                      ) : (
                        <div className="rounded-[6px] border border-[#DDD7CA] bg-[#FAF8F4] px-3 py-2 font-mono text-[11.5px] text-[#6B7280]">
                          {formatEnumLabel(question.fieldType, lang)}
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
        /* 3-Pane Studio */
        <div className="grid min-h-[calc(100vh-112px)] grid-cols-1 lg:grid-cols-[264px_1fr_312px]">
          {/* Left Outline Tree */}
          <aside className="flex flex-col border-b border-[#DDD7CA] bg-[#F5F2EB] lg:border-b-0 lg:border-e">
            <div className="border-b border-[#DDD7CA] p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute start-2.5 top-2.5 h-3.5 w-3.5 text-[#7A756A]" aria-hidden="true" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={lang === "ar" ? "بحث في عناصر النموذج..." : "Search form elements..."}
                  className="h-8 w-full rounded-[5px] border border-[#C9C1B2] bg-[#FAF8F4] ps-8 pe-3 text-[12px] text-[#14171D] focus:border-[#14171D] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5">
              <ul className="list-none m-0 p-0 space-y-2">
                {sections.map((section) => {
                  const filteredQs = section.questions.filter((q) => {
                    if (!searchQuery.trim()) return true
                    const term = searchQuery.toLowerCase()
                    return q.promptEn.toLowerCase().includes(term) || q.code.toLowerCase().includes(term)
                  })
                  return (
                    <li key={section.id} className="list-none m-0 overflow-hidden rounded-[6px] border border-[#DDD7CA] bg-[#FAF8F4]">
                      <button
                        type="button"
                        className={`flex w-full items-center justify-between gap-2 border-b border-[#E7E2D7] px-3 py-2 text-start text-[11px] font-semibold ${
                          selected?.sectionId === section.id && selected.kind === "section"
                            ? "bg-[#E6DFD2] text-[#14171D]"
                            : "bg-[#ECE8DF]/75 text-[#3D424D]"
                        }`}
                        onClick={() => setSelected({ kind: "section", sectionId: section.id })}
                      >
                        <span className="truncate">
                          <bdi dir="ltr" className="font-mono text-[#5B564D]">{section.code}</bdi> {section.titleEn}
                        </span>
                        <span className="shrink-0 font-mono text-[10.5px] text-[#5B564D]">{section.questions.length}</span>
                      </button>

                      <ul className="list-none m-0 p-1 space-y-0.5">
                        {filteredQs.map((question) => {
                          const isSelected = selected?.questionId === question.id
                          return (
                            <li key={question.id} className="list-none m-0">
                              <button
                                type="button"
                                className={`relative flex w-full flex-col gap-0.5 rounded-[5px] px-2.5 py-2 text-start transition-colors ${
                                  isSelected ? "bg-[#ECE8DF] text-[#14171D]" : "text-[#3D424D] hover:bg-[#F5F2EB]"
                                }`}
                                onClick={() => setSelected({ kind: "question", sectionId: section.id, questionId: question.id })}
                              >
                                {isSelected ? <span className="absolute start-0 top-1.5 bottom-1.5 w-[2px] bg-[#D9461F]" /> : null}
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-mono text-[10.5px] font-medium text-[#5B564D]">{question.code}</span>
                                  {question.autoFlagOnUnsafe ? (
                                    <span className="rounded-[4px] border border-[#F2C3B5] bg-[#FCEAE4] px-1.5 font-mono text-[10px] font-medium uppercase text-[#B53717]">
                                      {question.defaultFindingSeverity ?? "FLAG"}
                                    </span>
                                  ) : null}
                                </div>
                                <span className="truncate text-[12px] font-medium text-[#14171D]">{question.promptEn}</span>
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    </li>
                  )
                })}
              </ul>
            </div>

            <div className="border-t border-[#DDD7CA] p-3 space-y-2.5">
              {canEdit && !published ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    className="inline-flex h-8 items-center justify-center gap-1 rounded-[6px] border border-[#C9C1B0] bg-[#FAF8F4] px-2 text-[11.5px] font-semibold text-[#13161B] hover:bg-[#E4DFD4]"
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
                    <span>{t("Add section")}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!selectedSection}
                    className="inline-flex h-8 items-center justify-center gap-1 rounded-[6px] border border-[#C9C1B0] bg-[#FAF8F4] px-2 text-[11.5px] font-semibold text-[#13161B] hover:bg-[#E4DFD4] disabled:opacity-50"
                    onClick={() => selectedSection && addQuestionToSection(selectedSection)}
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t("Add question")}</span>
                  </button>
                </div>
              ) : null}
              <p className="text-center font-mono text-[10px] text-[#6B7280]">
                {totalFields} Fields · {logicRules} Logic Rules
              </p>
            </div>
          </aside>

          {/* Center Dotted Architectural Canvas */}
          <section className="sq-dot-canvas overflow-y-auto px-4 py-6 sm:px-8">
            <div className="mx-auto max-w-[660px] space-y-5">
              {sections.map((section) => (
                <div key={section.id} className="space-y-3">
                  <div className="flex items-center justify-between border-b border-[#DDD7CA] pb-2">
                    <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.09em] text-[#5B564D]">
                      {section.code} {section.titleEn} /{" "}
                      <span dir="rtl" className="font-sans text-[12px] font-medium normal-case tracking-normal text-[#3D424D]">
                        {section.titleAr}
                      </span>
                    </p>
                    {canEdit && !published ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => addQuestionToSection(section)}
                          className="inline-flex h-7 items-center gap-1 rounded-[5px] border border-[#C9C1B0] bg-[#FAF8F4] px-2 text-[11px] font-semibold text-[#13161B] hover:bg-[#ECE8DF]"
                        >
                          <Plus className="h-3 w-3" /> {t("Add question")}
                        </button>
                        <button
                          type="button"
                          aria-label={t("Delete section")}
                          onClick={() => setSections((current) => current.filter((entry) => entry.id !== section.id))}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-[5px] border border-[#DDD7CA] bg-[#FAF8F4] text-[#6B7280] hover:border-[#F2C3B5] hover:text-[#B53717]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : null}
                  </div>

                  <ul className="list-none m-0 p-0 space-y-3">
                    {section.questions.map((question) => {
                      const isSelected = selected?.questionId === question.id
                      return (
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
                          onClick={() => setSelected({ kind: "question", sectionId: section.id, questionId: question.id })}
                          className="list-none m-0 cursor-pointer"
                        >
                          {isSelected && canEdit && !published ? (
                            <div className="mb-2 flex justify-center">
                              <div className="inline-flex items-center gap-1 rounded-[6px] border border-[#C9C1B2] bg-[#FAF8F4] px-2 py-1 text-[11.5px] font-medium text-[#14171D]">
                                <button
                                  type="button"
                                  aria-label={t("Move up")}
                                  onClick={(e) => { e.stopPropagation(); moveQuestion(section.id, question.id, -1) }}
                                  className="rounded-[4px] p-1 text-[#5B564D] hover:bg-[#ECE8DF] hover:text-[#14171D]"
                                >
                                  <ChevronUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={t("Move down")}
                                  onClick={(e) => { e.stopPropagation(); moveQuestion(section.id, question.id, 1) }}
                                  className="rounded-[4px] p-1 text-[#5B564D] hover:bg-[#ECE8DF] hover:text-[#14171D]"
                                >
                                  <ChevronDown className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={t("Duplicate")}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    updateSection(section.id, {
                                      questions: section.questions.flatMap((entry) =>
                                        entry.id === question.id
                                          ? [entry, { ...entry, id: `${entry.id}-copy-${Date.now()}`, code: `${entry.code}-copy` }]
                                          : [entry],
                                      ),
                                    })
                                  }}
                                  className="inline-flex items-center gap-1 rounded-[4px] px-2 py-1 text-[#3D424D] hover:bg-[#ECE8DF] hover:text-[#14171D]"
                                >
                                  <Copy className="h-3.5 w-3.5" />
                                  <span>{t("Duplicate")}</span>
                                </button>
                                <button
                                  type="button"
                                  aria-label={t("Delete question")}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    updateSection(section.id, { questions: section.questions.filter((entry) => entry.id !== question.id) })
                                  }}
                                  className="inline-flex items-center gap-1 rounded-[4px] px-2 py-1 text-[#B53717] hover:bg-[#FCEAE4]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span>{t("Delete question")}</span>
                                </button>
                              </div>
                            </div>
                          ) : null}

                          <div
                            className={`relative rounded-[6px] bg-[#FAF8F4] p-4 transition-colors ${
                              isSelected
                                ? "border border-[#14171D]"
                                : "border border-[#DDD7CA] hover:border-[#B9B1A1]"
                            }`}
                          >
                            {isSelected ? (
                              <>
                                <span className="pointer-events-none absolute -start-1 -top-1 h-2 w-2 bg-[#14171D]" />
                                <span className="pointer-events-none absolute -end-1 -top-1 h-2 w-2 bg-[#14171D]" />
                                <span className="pointer-events-none absolute -start-1 -bottom-1 h-2 w-2 bg-[#14171D]" />
                                <span className="pointer-events-none absolute -end-1 -bottom-1 h-2 w-2 bg-[#14171D]" />
                              </>
                            ) : null}

                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E2D7] pb-2.5 font-mono text-[11px] font-medium uppercase text-[#5B564D]">
                              <div className="flex flex-wrap items-center gap-2">
                                <span>{question.code}</span>
                                <span>·</span>
                                <span>{formatEnumLabel(question.fieldType, "en").toUpperCase()}</span>
                                {question.autoFlagOnUnsafe ? (
                                  <span className="rounded-[4px] border border-[#F2C3B5] bg-[#FCEAE4] px-2 py-0.5 text-[10.5px] font-semibold text-[#B53717]">
                                    {severityWord(question.defaultFindingSeverity, lang)}
                                  </span>
                                ) : null}
                              </div>
                              {question.scoringWeight ? <span>{question.scoringWeight} PTS</span> : null}
                            </div>

                            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:divide-x sm:divide-[#EAE5DA] rtl:sm:divide-x-reverse">
                              <p dir="ltr" className="text-[13.5px] font-semibold text-[#13161B] pe-2">
                                {question.promptEn} {question.required ? <span className="text-[#D9461F]">*</span> : null}
                              </p>
                              <p dir="rtl" className="text-[13.5px] font-semibold text-[#13161B] ps-2">
                                {question.promptAr}
                              </p>
                            </div>

                            {isChoiceType(question.fieldType) ? (
                              choicesFor(question.options, question.optionsAr).length > 0 ? (
                                <ul className="mt-2.5 flex flex-wrap gap-1.5">
                                  {choicesFor(question.options, question.optionsAr).map((choice, position) => (
                                    <li key={position} className="rounded-[4px] border border-[#DDD7CA] bg-[#F5F2EB] px-1.5 py-0.5 text-[11px] text-[#3D424D]">
                                      <bdi>{choice.en || choice.ar}</bdi>
                                    </li>
                                  ))}
                                </ul>
                              ) : (
                                <p className="mt-2.5 text-[11px] font-semibold text-[#B53717]">{t("No options yet")}</p>
                              )
                            ) : null}
                          </div>

                          {isSelected && question.autoFlagOnUnsafe ? (
                            <div className="flex flex-col items-center">
                              <svg viewBox="0 0 420 56" className="h-[52px] w-full max-w-[420px]" aria-hidden="true">
                                <line x1="210" y1="0" x2="210" y2="52" stroke="#D9461F" strokeWidth="1.8" />
                                <rect x="40" y="14" width="340" height="24" rx="5" fill="#FAF8F4" stroke="#DDD7CA" />
                                <text x="210" y="30" textAnchor="middle" className="fill-[#13161B] font-mono text-[9.5px] font-bold">
                                  IF UNSAFE ──→ RAISE {severityWord(question.defaultFindingSeverity, "en").toUpperCase()} FINDING
                                </text>
                              </svg>
                            </div>
                          ) : null}
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </section>

          {/* Right Docked Inspector | Live Field Device */}
          <aside className="flex flex-col border-t border-[#DDD7CA] bg-[#F5F2EB] lg:border-s lg:border-t-0">
            <div className="border-b border-[#DDD7CA] bg-[#EFECE5] p-2.5">
              <div className="grid grid-cols-2 gap-1 rounded-[5px] border border-[#DDD7CA] bg-[#ECE8DF] p-0.5">
                <button
                  type="button"
                  onClick={() => setRightPane("inspector")}
                  className={`h-8 rounded-[4px] text-[12px] font-medium transition-colors ${
                    rightPane === "inspector" ? "bg-[#FAF8F4] text-[#14171D] border border-[#DDD7CA]" : "text-[#5B564D] hover:text-[#14171D]"
                  }`}
                >
                  {t("Properties")}
                </button>
                <button
                  type="button"
                  onClick={() => setRightPane("device")}
                  className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-[4px] text-[12px] font-medium transition-colors ${
                    rightPane === "device" ? "bg-[#FAF8F4] text-[#14171D] border border-[#DDD7CA]" : "text-[#5B564D] hover:text-[#14171D]"
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[#D9461F]" />
                  <span>{lang === "ar" ? "جهاز الميدان" : "Live Field Device"}</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {rightPane === "device" && selectedQuestion ? (
                <FieldDevicePreview question={selectedQuestion} lang={lang} t={t} />
              ) : !selected ? (
                <p className="text-[12.5px] text-[#6B7280]">{t("Select a section or a question to edit it.")}</p>
              ) : selected.kind === "section" && selectedSection ? (
                <div className="space-y-3">
                  <label className="block text-[11.5px] font-semibold text-[#374151]">
                    {t("Section code")}
                    <input className="sq-input mt-1" value={selectedSection.code} onChange={(e) => updateSection(selectedSection.id, { code: e.target.value })} disabled={published} />
                  </label>
                  <label className="block text-[11.5px] font-semibold text-[#374151]">
                    {t("Title (English)")}
                    <input className="sq-input mt-1" value={selectedSection.titleEn} onChange={(e) => updateSection(selectedSection.id, { titleEn: e.target.value })} disabled={published} />
                  </label>
                  <label className="block text-[11.5px] font-semibold text-[#374151]">
                    {t("Title (Arabic)")}
                    <input dir="rtl" className="sq-input mt-1" value={selectedSection.titleAr} onChange={(e) => updateSection(selectedSection.id, { titleAr: e.target.value })} disabled={published} />
                  </label>
                </div>
              ) : selectedQuestion && selected ? (
                <div className="space-y-3">
                  <label className="block text-[11.5px] font-semibold text-[#374151]">
                    {t("Question code")}
                    <input className="sq-input mt-1 font-mono" value={selectedQuestion.code} onChange={(e) => updateQuestion(selected.sectionId, selectedQuestion.id, { code: e.target.value })} disabled={published} />
                  </label>
                  <label className="block text-[11.5px] font-semibold text-[#374151]">
                    {t("Prompt (English)")}
                    <textarea className="sq-input mt-1" rows={2} value={selectedQuestion.promptEn} onChange={(e) => updateQuestion(selected.sectionId, selectedQuestion.id, { promptEn: e.target.value })} disabled={published} />
                  </label>
                  <label className="block text-[11.5px] font-semibold text-[#374151]">
                    {t("Prompt (Arabic)")}
                    <textarea dir="rtl" className="sq-input mt-1" rows={2} value={selectedQuestion.promptAr} onChange={(e) => updateQuestion(selected.sectionId, selectedQuestion.id, { promptAr: e.target.value })} disabled={published} />
                  </label>
                  <label className="block text-[11.5px] font-semibold text-[#374151]">
                    {t("Field type")}
                    <select className="sq-select mt-1 w-full" value={selectedQuestion.fieldType} onChange={(e) => changeFieldType(selected.sectionId, selectedQuestion.id, e.target.value)} disabled={published}>
                      {FIELD_TYPES.map((type) => (
                        <option key={type} value={type}>{formatEnumLabel(type, lang)}</option>
                      ))}
                      {FIELD_TYPES.includes(selectedQuestion.fieldType as (typeof FIELD_TYPES)[number]) ? null : (
                        <option value={selectedQuestion.fieldType}>{formatEnumLabel(selectedQuestion.fieldType, lang)}</option>
                      )}
                    </select>
                  </label>
                  <label className="flex items-center gap-2 text-[12px] font-semibold text-[#374151]">
                    <input type="checkbox" className="h-4 w-4 accent-[#D9461F]" checked={selectedQuestion.required} onChange={(e) => updateQuestion(selected.sectionId, selectedQuestion.id, { required: e.target.checked })} disabled={published} />
                    {t("Required")}
                  </label>
                  {isChoiceType(selectedQuestion.fieldType) ? (
                    <fieldset className="rounded-[7px] border border-[#DDD7CA] bg-[#FAF8F4] p-3">
                      <legend className="px-1 font-mono text-[10px] font-bold uppercase text-[#6B7280]">{t("Answer options")}</legend>
                      <div className="space-y-2">
                        {choicesFor(selectedQuestion.options, selectedQuestion.optionsAr).map((choice, index) => (
                          <div key={index} className="rounded-[6px] border border-[#E7E2D7] bg-[#FAF8F4] p-2">
                            <div className="flex items-center justify-between gap-2 pb-1.5">
                              <span className="font-mono text-[10px] font-bold uppercase text-[#6B7280]">{t("Option")} {index + 1}</span>
                              <button
                                type="button"
                                aria-label={`${t("Remove option")} ${index + 1}`}
                                onClick={() => removeChoice(selected.sectionId, selectedQuestion.id, index)}
                                disabled={published}
                                className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-[#B53717] hover:bg-[#FCEAE4] disabled:opacity-40"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                            <input
                              className="sq-input"
                              dir="ltr"
                              value={choice.en}
                              aria-label={`${t("Option")} ${index + 1} — ${t("Option (English)")}`}
                              placeholder={t("Option (English)")}
                              onChange={(e) => setChoiceLabel(selected.sectionId, selectedQuestion.id, index, { en: e.target.value })}
                              disabled={published}
                            />
                            <input
                              className="sq-input mt-1.5"
                              dir="rtl"
                              value={choice.ar}
                              aria-label={`${t("Option")} ${index + 1} — ${t("Option (Arabic)")}`}
                              placeholder={t("Option (Arabic)")}
                              onChange={(e) => setChoiceLabel(selected.sectionId, selectedQuestion.id, index, { ar: e.target.value })}
                              disabled={published}
                            />
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => addChoice(selected.sectionId, selectedQuestion.id)}
                        disabled={published}
                        className="mt-2 inline-flex h-8 w-full items-center justify-center gap-1 rounded-[5px] border border-[#C9C1B0] bg-[#FAF8F4] text-[11.5px] font-semibold text-[#13161B] hover:bg-[#E4DFD4] disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        {t("Add option")}
                      </button>
                      {choicesFor(selectedQuestion.options, selectedQuestion.optionsAr).length < MIN_CHOICES ? (
                        <p className="mt-1.5 text-[10.5px] text-[#B53717]">{t("A choice question needs at least two options.")}</p>
                      ) : null}
                    </fieldset>
                  ) : null}

                  <fieldset className="rounded-[7px] border border-[#DDD7CA] bg-[#FAF8F4] p-3 space-y-2">
                    <legend className="px-1 font-mono text-[10px] font-bold uppercase text-[#6B7280]">{t("Finding trigger")}</legend>
                    <label className="flex items-center gap-2 text-[12px] text-[#13161B]">
                      <input type="checkbox" className="h-4 w-4 accent-[#D9461F]" checked={selectedQuestion.autoFlagOnUnsafe} onChange={(e) => updateQuestion(selected.sectionId, selectedQuestion.id, { autoFlagOnUnsafe: e.target.checked })} disabled={published} />
                      {t("Derives Finding if unsafe")}
                    </label>
                    {selectedQuestion.autoFlagOnUnsafe ? (
                      <label className="block text-[11px] font-semibold text-[#4B5563]">
                        {t("Default severity")}
                        <select
                          className="sq-select mt-1 w-full"
                          value={selectedQuestion.defaultFindingSeverity ?? "medium"}
                          onChange={(e) => updateQuestion(selected.sectionId, selectedQuestion.id, { defaultFindingSeverity: e.target.value })}
                          disabled={published}
                        >
                          {SEVERITY_ORDER.map((value) => (
                            <option key={value} value={value}>{formatEnumLabel(value, lang)}</option>
                          ))}
                        </select>
                      </label>
                    ) : null}
                  </fieldset>

                  <label className="block text-[11.5px] font-semibold text-[#374151]">
                    {t("Depends on question code")}
                    <input
                      className="sq-input mt-1 font-mono"
                      value={selectedQuestion.conditionalRule?.dependsOnQuestionCode ?? ""}
                      onChange={(e) =>
                        updateQuestion(selected.sectionId, selectedQuestion.id, {
                          conditionalRule: e.target.value
                            ? {
                                dependsOnQuestionCode: e.target.value,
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

                  <label className="block text-[11.5px] font-semibold text-[#374151]">
                    {t("Score weight")}
                    <input
                      type="number"
                      className="sq-input mt-1 sq-tabular"
                      value={selectedQuestion.scoringWeight ?? ""}
                      onChange={(e) => updateQuestion(selected.sectionId, selectedQuestion.id, { scoringWeight: e.target.value === "" ? null : Number(e.target.value) })}
                      disabled={published}
                    />
                  </label>
                </div>
              ) : null}
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}
