"use client"

import { IsoDateInput } from "@/components/sentriq/iso-date-input"
import { useEffect, useMemo, useRef, useState } from "react"
import { ArrowDown, ArrowUp, Check, CheckCircle2, Copy, Eye, Plus, Save, Trash2, X } from "lucide-react"
import { answerableCount, calculateLocalScore, canAddAnswerable, createQuestion, evaluateConditions, evaluateFormula, getQuestionRuntimeStates, FIELD_TYPES, RUNNER_FIELD_TYPES, localizeAnswerError, newId, roundCalculated, validateForm, type ChildField, type FieldType, type FormDefinition, type Question } from "@/lib/forms/domain"
import { localDigits } from "@/lib/sentriq/format"
import { escapeClosesScreen, screenTrapsTab, trapTarget } from "@/lib/ui/modal-keys"
import { localizeValidation, reviewStagesText } from "@/lib/forms/lifecycle-messages"
import { DEFAULT_REVIEW_STAGES } from "@/lib/inspections/policy"
import { arQuestions, arSections } from "@/lib/inspections/ar-plural"
import { fieldsCount, trBuilder } from "@/lib/forms/builder-i18n"
import type { BuilderSave } from "@/lib/forms/backend-forms"

const labels: Record<FieldType, string> = {
  short_text: "Short text", long_text: "Long text", integer: "Integer", decimal: "Decimal", date: "Date", time: "Time",
  datetime: "Date & time", boolean: "Yes / No", single_select: "Single select", multi_select: "Multi-select", reference: "Reference",
  user: "User", site: "Site", location: "Location", photo: "Photo", file: "File", attestation: "Attestation",
  signature: "Signature drawing", instruction: "Instruction", gps: "GPS coordinates", barcode_qr: "Barcode / QR",
  calculated: "Calculated", repeat_group: "Repeat group",
}

/** A date typed as YYYY-MM-DD (left to right in both languages). The native date box shows mm/dd/yyyy in Arabic, so it is not used. Commits only a real date or an empty box. */
const val = (q: Question, key: string, fallback = "") => String(q.config[key] ?? fallback)

export function InspectionBuilder({
  onClose,
  initial,
  language = "en",
  onSave,
  readOnly = false,
  banner,
  status,
}: {
  onClose: () => void
  initial: FormDefinition
  language?: "en" | "ar"
  onSave?: BuilderSave
  readOnly?: boolean
  banner?: string
  status?: string
}) {
  const locked = Boolean(readOnly)
  const rtl = language === "ar"
  const T = (en: string) => trBuilder(rtl, en)
  // A published form is replaced in place, so its save is not a draft save.
  const saveLabel = T(status === "published" ? "Save changes" : "Save draft")
  const labelsT = Object.fromEntries(Object.entries(labels).map(([k, v]) => [k, trBuilder(rtl, v)])) as Record<FieldType, string>

  const [form, setForm] = useState<FormDefinition>(initial)
  const [activeQuestion, setActiveQuestion] = useState(form.questions[0]?.id ?? "")
  const [activeSection, setActiveSection] = useState(form.questions[0]?.sectionId ?? form.sections[0]?.id ?? "")
  const [preview, setPreview] = useState(locked)
  const [previewLanguage, setPreviewLanguage] = useState<"en" | "ar">(language)
  const [noticeErr, setNoticeErr] = useState(false)
  const [saved, setSaved] = useState(true)
  const [discardArmed, setDiscardArmed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState("")
  const [isNarrow, setIsNarrow] = useState(false)
  const [mobileStructureOpen, setMobileStructureOpen] = useState(false)

  const TP = (en: string, locale: "en" | "ar" = previewLanguage) => trBuilder(locale === "ar", en)
  const say = (m: string, err = false) => { setNotice(m); setNoticeErr(err) }
  const panelRef = useRef<HTMLElement>(null)

  const prevInitialRev = useRef(initial.revision)
  useEffect(() => {
    if (initial.revision !== prevInitialRev.current) {
      prevInitialRev.current = initial.revision
      setForm((cur) => (cur.revision === initial.revision ? cur : { ...cur, revision: initial.revision }))
    }
  }, [initial.revision])

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return
    const mq = window.matchMedia("(max-width: 760px)")
    const sync = () => setIsNarrow(mq.matches)
    sync()
    mq.addEventListener("change", sync)
    return () => mq.removeEventListener("change", sync)
  }, [])

  /** Close button and Escape do the same thing: warn on unsaved edits in edit mode, or close immediately when saved or read-only. */
  const requestClose = () => {
    if (locked || saved || discardArmed) { onClose(); return }
    say(T("Save the draft first, or press Close again to discard."), true)
    setDiscardArmed(true)
  }

  const onPanelKey = (event: React.KeyboardEvent<HTMLElement>) => {
    const nested = !!document.querySelector(".inspection-modal")
    if (escapeClosesScreen(event.key, nested, event.defaultPrevented, event.nativeEvent.isComposing, (event.target as HTMLElement).tagName)) {
      event.preventDefault()
      requestClose()
      return
    }
    if (!screenTrapsTab(event.key, nested, event.defaultPrevented) || !panelRef.current) return
    const items = Array.from(
      panelRef.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),textarea:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])'),
    ).filter((el) => el.offsetParent !== null)
    const target = trapTarget(items.length, items.indexOf(document.activeElement as HTMLElement), event.shiftKey)
    if (target !== null) { event.preventDefault(); items[target].focus() }
  }

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    panelRef.current?.querySelector<HTMLElement>(".ib-icon-button")?.focus()
    return () => {
      try {
        if (opener && typeof opener.focus === "function" && document.contains(opener)) {
          opener.focus()
        } else {
          window.requestAnimationFrame(() => {
            const fallback = document.querySelector<HTMLElement>("main#main-content button:not([disabled]), main#main-content [tabindex]")
            fallback?.focus?.()
          })
        }
      } catch {
        // Ignore if environment has no DOM on teardown.
      }
    }
  }, [])

  const [answers, setAnswers] = useState<Record<string, unknown>>({})
  const [evidenceFiles, setEvidenceFiles] = useState<Record<string, File[]>>({})

  const saveNow = async () => {
    if (locked || !onSave) return
    setSaving(true)
    setDiscardArmed(false)
    const r = await onSave(form)
    setSaving(false)
    if (r.ok) {
      if (typeof r.revision === "number") {
        prevInitialRev.current = r.revision
        setForm((cur) => ({ ...cur, revision: r.revision! }))
      }
      setSaved(true)
      const issues = validateForm(form)
      const base = r.message ?? T("Draft saved.")
      say(issues.length ? `${base} (${T("Validation issues")}: ${localDigits(String(issues.length), language)})` : base)
    } else {
      say(r.message ?? T("Save failed"), true)
    }
  }

  const checkForm = () => {
    const errors = validateForm(form)
    if (!errors.length) {
      say(T("No validation issues found."))
      return
    }
    const first = errors.find((item) => item.questionId)
    if (first?.questionId) {
      const target = form.questions.find((item) => item.id === first.questionId)
      setPreview(false)
      setActiveQuestion(first.questionId)
      if (target) setActiveSection(target.sectionId)
    }
    const shown = errors.slice(0, 5).map((item) => localizeValidation(item.message, language))
    const more = errors.length > 5 ? ` (+${localDigits(String(errors.length - 5), language)})` : ""
    say(`${shown.join(" · ")}${more}`, true)
  }

  const q = form.questions.find((item) => item.id === activeQuestion)
  const section = form.sections.find((item) => item.id === activeSection) ?? form.sections[0]
  const runtimeStates = useMemo(() => getQuestionRuntimeStates(form, answers), [form, answers])
  const localScore = useMemo(() => calculateLocalScore(form, answers), [form, answers])
  const visible = useMemo(() => evaluateConditions(form, answers), [form, answers])
  const [settingsOpen, setSettingsOpen] = useState(() => typeof window === "undefined" || window.innerWidth > 480)
  const hideStructure = isNarrow && preview && !mobileStructureOpen

  const updateForm = (next: FormDefinition) => {
    if (locked) return
    setForm({ ...next, modifiedAt: new Date().toISOString() })
    setSaved(false)
    setDiscardArmed(false)
  }
  const updateQuestion = (id: string, patch: Partial<Question>) =>
    updateForm({ ...form, questions: form.questions.map((item) => (item.id === id ? { ...item, ...patch } : item)) })

  const addSection = () => {
    if (locked) return
    const added = {
      id: newId("section"),
      title: { en: `Section ${form.sections.length + 1}`, ar: `القسم ${localDigits(String(form.sections.length + 1), "ar")}` },
      description: { en: "", ar: "" },
      questionIds: [],
    }
    updateForm({ ...form, sections: [...form.sections, added] })
    setActiveSection(added.id)
    setActiveQuestion("")
  }

  const addQuestion = (type: FieldType) => {
    if (locked) return
    if (type !== "instruction" && !canAddAnswerable(form)) {
      say(T("The limit is 150 answerable questions."), true)
      return
    }
    const target = section ?? { id: newId("section"), title: { en: "Section 1", ar: localDigits("القسم 1", "ar") }, description: { en: "", ar: "" }, questionIds: [] }
    const question = createQuestion(type, target.id)
    const sections = form.sections.length
      ? form.sections.map((item) => (item.id === target.id ? { ...item, questionIds: [...item.questionIds, question.id] } : item))
      : [target]
    updateForm({ ...form, sections, questions: [...form.questions, question] })
    setActiveSection(target.id)
    setActiveQuestion(question.id)
  }

  const deleteQuestion = (id: string) => {
    if (locked) return
    const nextQuestions = form.questions.filter((item) => item.id !== id)
    updateForm({
      ...form,
      questions: nextQuestions.map((item) => ({
        ...item,
        conditions: item.conditions.filter((rule) => rule.sourceQuestionId !== id && rule.targetQuestionId !== id),
      })),
      sections: form.sections.map((item) => ({ ...item, questionIds: item.questionIds.filter((questionId) => questionId !== id) })),
    })
    if (activeQuestion === id) {
      const next = nextQuestions.find((item) => item.sectionId === activeSection) ?? nextQuestions[0]
      setActiveQuestion(next?.id ?? "")
      if (next) setActiveSection(next.sectionId)
    }
  }

  const duplicateQuestion = (question: Question) => {
    if (locked) return
    if (question.type !== "instruction" && !canAddAnswerable(form)) {
      say(T("The limit is 150 answerable questions."), true)
      return
    }
    const duplicate = structuredClone(question)
    duplicate.id = newId("question")
    duplicate.title = { en: `${question.title.en} (copy)`, ar: `${question.title.ar} (نسخة)` }
    duplicate.conditions = []
    if (duplicate.config.choices) duplicate.config.choices = duplicate.config.choices.map((choice) => ({ ...choice, id: newId("choice") }))
    if (duplicate.config.children) duplicate.config.children = duplicate.config.children.map((child) => ({ ...child, id: newId("child") }))
    const sectionId = question.sectionId
    updateForm({
      ...form,
      questions: [...form.questions, duplicate],
      sections: form.sections.map((item) => (item.id === sectionId ? { ...item, questionIds: [...item.questionIds, duplicate.id] } : item)),
    })
    setActiveSection(sectionId)
    setActiveQuestion(duplicate.id)
  }

  const moveQuestion = (questionId: string, sectionId: string) => {
    if (locked || !form.sections.some((item) => item.id === sectionId)) return
    updateForm({
      ...form,
      questions: form.questions.map((item) => (item.id === questionId ? { ...item, sectionId } : item)),
      sections: form.sections.map((item) => ({
        ...item,
        questionIds: item.id === sectionId
          ? [...item.questionIds.filter((id) => id !== questionId), questionId]
          : item.questionIds.filter((id) => id !== questionId),
      })),
    })
    setActiveSection(sectionId)
  }

  const reorderSection = (index: number, delta: -1 | 1) => {
    if (locked) return
    const nextIdx = index + delta
    if (nextIdx < 0 || nextIdx >= form.sections.length) return
    const sections = [...form.sections]
    const [moved] = sections.splice(index, 1)
    sections.splice(nextIdx, 0, moved)
    updateForm({ ...form, sections })
  }

  const reorderQuestion = (sectionId: string, index: number, delta: -1 | 1) => {
    if (locked) return
    const sec = form.sections.find((item) => item.id === sectionId)
    if (!sec) return
    const nextIdx = index + delta
    if (nextIdx < 0 || nextIdx >= sec.questionIds.length) return
    const questionIds = [...sec.questionIds]
    const [moved] = questionIds.splice(index, 1)
    questionIds.splice(nextIdx, 0, moved)
    const sections = form.sections.map((item) => (item.id === sectionId ? { ...item, questionIds } : item))
    const orderedIds = sections.flatMap((item) => item.questionIds)
    const byId = new Map(form.questions.map((item) => [item.id, item]))
    const questions = [
      ...orderedIds.map((qid) => byId.get(qid)).filter((item): item is Question => Boolean(item)),
      ...form.questions.filter((item) => !orderedIds.includes(item.id)),
    ]
    updateForm({ ...form, sections, questions })
  }

  const deleteSection = (sectionId: string) => {
    if (locked) return
    if (form.sections.length < 2) {
      say(T("A form must keep at least one section."), true)
      return
    }
    const removed = form.sections.find((item) => item.id === sectionId)
    if (!removed) return
    const destination = form.sections.find((item) => item.id !== sectionId)!
    const confirmText = removed.questionIds.length
      ? (rtl
        ? `انقل ${localDigits(String(removed.questionIds.length), "ar")} سؤالًا إلى «${destination.title.ar || destination.title.en}» واحذف هذا القسم؟`
        : `Move ${removed.questionIds.length} question(s) to “${destination.title.en}” and delete this section?`)
      : T("Delete this empty section?")
    if (!window.confirm(confirmText)) return
    const movedIds = new Set(removed.questionIds)
    updateForm({
      ...form,
      sections: form.sections
        .filter((item) => item.id !== sectionId)
        .map((item) => (item.id === destination.id ? { ...item, questionIds: [...item.questionIds, ...removed.questionIds] } : item)),
      questions: form.questions.map((item) => (movedIds.has(item.id) ? { ...item, sectionId: destination.id } : item)),
    })
    setActiveSection(destination.id)
    if (activeQuestion && movedIds.has(activeQuestion)) setActiveQuestion("")
  }

  const field = (label: string, key: string, type = "text", dir?: "ltr" | "rtl") => (
    <label className="fb-field">
      {label}
      <input
        type={type}
        dir={dir ?? (type === "number" || type === "date" ? "ltr" : undefined)}
        value={val(q!, key)}
        onChange={(event) =>
          updateQuestion(q!.id, {
            config: {
              ...q!.config,
              [key]: type === "number" ? (event.target.value === "" ? undefined : Number(event.target.value)) : event.target.value,
            },
          })
        }
      />
    </label>
  )

  const previewControl = (question: Question, locale: "en" | "ar" = language, controlId?: string) => {
    const P = (en: string) => trBuilder(locale === "ar", en)
    const value = answers[question.id] ?? ""
    const update = (v: unknown) => setAnswers((current) => ({ ...current, [question.id]: v }))
    const qLabel = question.title[locale] || question.title.en || P("Question")

    if (question.type === "instruction") {
      return (
        <p className="fb-instruction">
          {String((question.config.content as { [key: string]: string } | undefined)?.[locale] || P("Instruction"))}
        </p>
      )
    }
    if (question.type === "calculated") {
      try {
        const result = evaluateFormula(String(question.config.formula ?? ""), answers, form.questions)
        const formatted = roundCalculated(
          result,
          Number(question.config.precision ?? 2),
          (question.config.rounding as "half_up" | "half_even" | "truncate" | undefined) ?? "half_up",
        ).toFixed(Number(question.config.precision ?? 2))
        return <output id={controlId} dir="ltr" aria-label={`${qLabel} ${P("calculated result")}`}>{localDigits(formatted, locale)}</output>
      } catch {
        return <output id={controlId} aria-label={`${qLabel} ${P("calculated result")}`}>{P("Enter valid numeric dependencies to calculate.")}</output>
      }
    }
    if (question.type === "reference" || question.type === "user" || question.type === "site") {
      const options = question.type === "reference"
        ? (question.config.recordTypes as string[] | undefined) ?? ["Inspection", "Finding"]
        : question.type === "user"
          ? ["Sample user · Mariam Hassan", "Sample user · Samir Farouk", "Sample user · Noura Saeed"]
          : ["Sample site · Central facility", "Sample site · North warehouse", "Sample site · East office"]
      return (
        <div className="fb-demo-control">
          <small>{P("Sample data only — not connected to live records")}</small>
          <select id={controlId} aria-label={qLabel} value={String(value)} onChange={(event) => update(event.target.value)}>
            <option value="">{P("Choose…")}</option>
            {options.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </div>
      )
    }
    if (["short_text", "location", "barcode_qr", "gps"].includes(question.type)) {
      return (
        <input
          id={controlId}
          aria-label={qLabel}
          dir={question.type === "gps" || question.type === "barcode_qr" ? "ltr" : undefined}
          value={String(value)}
          placeholder={
            question.type === "gps"
              ? P("Latitude, longitude (manual entry)")
              : question.type === "location"
                ? P("Building, floor, or area")
                : P("Enter a response")
          }
          onChange={(e) => update(e.target.value)}
        />
      )
    }
    if (question.type === "long_text") {
      return <textarea id={controlId} aria-label={qLabel} value={String(value)} onChange={(e) => update(e.target.value)} />
    }
    if (question.type === "attestation") {
      return (
        <label className="fb-check">
          <input id={controlId} type="checkbox" checked={Boolean(value)} onChange={(e) => update(e.target.checked)} />
          <span>{String((question.config.statement as { [key: string]: string } | undefined)?.[locale] || P("I acknowledge"))}</span>
        </label>
      )
    }
    if (question.type === "boolean") {
      const yes = question.config.yesLabel as { en?: string; ar?: string } | undefined
      const no = question.config.noLabel as { en?: string; ar?: string } | undefined
      return (
        <select
          id={controlId}
          aria-label={qLabel}
          value={value === true ? "true" : value === false ? "false" : ""}
          onChange={(event) => update(event.target.value === "" ? "" : event.target.value === "true")}
        >
          <option value="">{P("Choose…")}</option>
          <option value="true">{yes?.[locale] || P("Yes")}</option>
          <option value="false">{no?.[locale] || P("No")}</option>
        </select>
      )
    }
    if (question.type === "single_select" || question.type === "multi_select") {
      return (
        <select
          id={controlId}
          aria-label={qLabel}
          multiple={question.type === "multi_select"}
          value={question.type === "multi_select" ? (Array.isArray(value) ? (value as string[]) : []) : String(value)}
          onChange={(event) =>
            update(
              question.type === "multi_select"
                ? Array.from(event.target.selectedOptions, (option) => option.value)
                : event.target.value,
            )
          }
        >
          <option value="" disabled={question.type === "multi_select"}>{P("Choose…")}</option>
          {(question.config.choices ?? []).map((choice) => (
            <option key={choice.id} value={choice.id}>{choice.label[locale] || choice.label.en}</option>
          ))}
        </select>
      )
    }
    if (question.type === "date" || question.type === "time" || question.type === "datetime") {
      return (
        <input
          id={controlId}
          aria-label={qLabel}
          type={question.type === "datetime" ? "datetime-local" : question.type}
          dir="ltr"
          value={String(value)}
          onChange={(e) => update(e.target.value)}
        />
      )
    }
    if (question.type === "integer" || question.type === "decimal") {
      return (
        <input
          id={controlId}
          aria-label={qLabel}
          type="number"
          dir="ltr"
          step={question.type === "integer" ? 1 : 10 ** -Number(question.config.precision ?? 2)}
          value={String(value)}
          onChange={(e) => update(e.target.value)}
        />
      )
    }
    if (question.type === "photo" || question.type === "file") {
      return (
        <div>
          <input
            id={controlId}
            aria-label={qLabel}
            type="file"
            accept={(question.config.mimeTypes as string[] | undefined)?.join(",")}
            multiple={Number(question.config.maxFiles ?? 1) > 1}
            onChange={(event) => update(Array.from(event.target.files ?? []))}
          />
          {Array.isArray(value) && value.length > 0 && (
            <ul>
              {(value as File[]).map((file) => (
                <li key={`${file.name}-${file.lastModified}`}>
                  {file.name} · {localDigits((file.size / 1024).toFixed(1), locale)} {P("KB")}
                </li>
              ))}
            </ul>
          )}
          <small>{P("Local selection only; files are not uploaded or persisted.")}</small>
        </div>
      )
    }
    if (question.type === "signature") {
      return (
        <div>
          <small>{P("Signature drawing preview ")}</small>
          <input
            id={controlId}
            aria-label={qLabel}
            type="text"
            value={String(value)}
            placeholder={P("Type name to simulate drawing")}
            onChange={(e) => update(e.target.value)}
          />
          <small>{P("Not a certified electronic signature.")}</small>
        </div>
      )
    }
    if (question.type === "repeat_group") {
      const rows = Array.isArray(value) ? (value as Record<string, string | boolean>[]) : []
      const children = question.config.children ?? []
      const minRows = Number(question.config.minRows ?? 0)
      const maxRows = Number(question.config.maxRows ?? 10)
      return (
        <fieldset className="fb-repeat-preview">
          <legend>{P("Repeating rows")} · {localDigits(String(rows.length), locale)}</legend>
          {rows.map((row, rowIndex) => (
            <div className="fb-repeat-row" key={rowIndex}>
              <strong>{P("Row")} {localDigits(String(rowIndex + 1), locale)}</strong>
              {children.map((child) => (
                <label className="fb-field" key={child.id}>
                  {child.label[locale] || child.label.en}
                  {child.type === "boolean" ? (
                    <input
                      type="checkbox"
                      checked={Boolean(row[child.id])}
                      onChange={(event) =>
                        update(rows.map((item, index) => (index === rowIndex ? { ...item, [child.id]: event.target.checked } : item)))
                      }
                    />
                  ) : (
                    <input
                      type={child.type === "integer" || child.type === "decimal" ? "number" : child.type === "date" ? "date" : "text"}
                      dir={child.type === "integer" || child.type === "decimal" || child.type === "date" ? "ltr" : undefined}
                      value={String(row[child.id] ?? "")}
                      onChange={(event) =>
                        update(rows.map((item, index) => (index === rowIndex ? { ...item, [child.id]: event.target.value } : item)))
                      }
                    />
                  )}
                </label>
              ))}
              <button
                type="button"
                className="ib-secondary"
                disabled={rows.length <= minRows}
                onClick={() => update(rows.filter((_, index) => index !== rowIndex))}
              >
                {P("Remove row")}
              </button>
            </div>
          ))}
          <button type="button" className="ib-secondary" disabled={rows.length >= maxRows} onClick={() => update([...rows, {}])}>
            {P("Add row")}
          </button>
        </fieldset>
      )
    }
    return <input id={controlId} aria-label={qLabel} value={String(value)} onChange={(e) => update(e.target.value)} />
  }

  const rowButtonStyle = (active: boolean) => ({
    display: "flex",
    flexDirection: "column" as const,
    gap: 3,
    padding: 8,
    border: 0,
    borderRadius: 4,
    background: active ? "#eaf0ec" : "transparent",
    color: active ? "var(--teal)" : "inherit",
    textAlign: "start" as const,
    fontSize: 12,
    cursor: "pointer",
    minWidth: 0,
  })

  return (
    <div className="ib-backdrop" role="presentation">
      <section ref={panelRef} onKeyDown={onPanelKey} className="fb-workspace" role="dialog" aria-modal="true" aria-labelledby="fb-title" dir={rtl ? "rtl" : "ltr"}>
        <header className="fb-header">
          <div>
            <p className="eyebrow">{T("SENTRIQ · FORM DESIGN")}</p>
            <h1 id="fb-title"><bdi>{form.title[language] || form.title.en}</bdi></h1>
            <p>{banner ?? (locked ? T("Read-only preview · editing is disabled") : T("Reusable template authoring · saved to the server"))}</p>
          </div>
          <div className="fb-head-actions">
            {locked ? (
              <span className="fb-save-state">{banner ?? T("Read-only")}</span>
            ) : (
              <span className="fb-save-state">
                {saved ? <Check size={14} aria-hidden="true" /> : null}
                {saved ? T("Saved") : T("Unsaved changes")}
              </span>
            )}
            <button type="button" className="ib-icon-button" onClick={requestClose} aria-label={T("Close builder")}>
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </header>

        {banner ? <p className="fb-instruction" role="status" style={{ margin: "8px 20px 0" }}>{banner}</p> : null}

        <div className={`fb-toolbar${settingsOpen ? "" : " fb-toolbar-collapsed"}`}>
          <button type="button" className="fb-settings-toggle ib-secondary" aria-expanded={settingsOpen} onClick={() => setSettingsOpen(!settingsOpen)}>
            {settingsOpen ? T("Hide settings") : T("Form settings")}
          </button>
          <label className="fb-field">
            {T("English title")}
            <input
              dir="ltr"
              disabled={locked}
              value={form.title.en}
              onChange={(e) => updateForm({ ...form, title: { ...form.title, en: e.target.value } })}
            />
          </label>
          <label className="fb-field" lang="ar">
            العنوان بالعربية
            <input
              dir="rtl"
              disabled={locked}
              value={form.title.ar}
              onChange={(e) => updateForm({ ...form, title: { ...form.title, ar: e.target.value } })}
            />
          </label>
          <label className="fb-field">
            {T("Category")}
            <input disabled={locked} value={form.category} onChange={(e) => updateForm({ ...form, category: e.target.value })} />
          </label>
          <label className="fb-field">
            {rtl ? reviewStagesText.label.ar : reviewStagesText.label.en}
            <select
              value={form.reviewStages ?? DEFAULT_REVIEW_STAGES}
              disabled={locked}
              onChange={(e) => updateForm({ ...form, reviewStages: Number(e.target.value) })}
            >
              {[0, 1, 2, 3].map((n) => (
                <option key={n} value={n}>{localDigits(String(n), rtl ? "ar" : "en")}</option>
              ))}
            </select>
            <small>{rtl ? reviewStagesText.hint.ar : reviewStagesText.hint.en}</small>
          </label>
          <label className="fb-field">
            {T("Review due")}
            <IsoDateInput
              language={language}
              disabled={locked}
              value={form.reviewDueDate ?? ""}
              onCommit={(v) => updateForm({ ...form, reviewDueDate: v || undefined })}
            />
          </label>
          <div className="fb-toolbar-actions">
            {isNarrow && preview ? (
              <button type="button" className="ib-secondary" aria-expanded={mobileStructureOpen} onClick={() => setMobileStructureOpen((v) => !v)}>
                {mobileStructureOpen ? T("Hide structure") : T("Show structure")}
              </button>
            ) : null}
            <button type="button" className="ib-secondary" onClick={() => setPreview(!preview)}>
              <Eye size={15} aria-hidden="true" />
              {preview ? T("Edit") : T("Preview")}
            </button>
            {!locked ? (
              <button type="button" className="ib-secondary" onClick={checkForm}>
                <CheckCircle2 size={15} aria-hidden="true" />
                {T("Check form")}
              </button>
            ) : null}
            {!locked ? (
              <button type="button" className="ib-primary" disabled={saving} onClick={saveNow}>
                <Save size={15} aria-hidden="true" />
                {saveLabel}
              </button>
            ) : null}
          </div>
        </div>

        <div className="fb-content" style={hideStructure ? { gridTemplateRows: "minmax(0, 1fr)" } : undefined}>
          {!hideStructure ? (
            <aside className="fb-structure">
              <div className="fb-structure-title">
                {T("STRUCTURE")} <span dir="ltr">{localDigits(`${answerableCount(form)}/150`, language)}</span>
              </div>
              {form.sections.map((s, sIdx) => (
                <div className={`fb-section ${activeSection === s.id ? "active" : ""}`} key={s.id}>
                  <div className="fb-section-row">
                    <button
                      type="button"
                      className="fb-section-select"
                      style={{ ...rowButtonStyle(activeSection === s.id && !activeQuestion), flex: 1 }}
                      aria-pressed={activeSection === s.id}
                      onClick={() => { setActiveSection(s.id); setActiveQuestion("") }}
                    >
                      <strong><bdi>{s.title[language] || s.title.en}</bdi></strong>
                    </button>
                    {!locked ? (
                      <span className="fb-reorder">
                        <button
                          type="button"
                          disabled={sIdx === 0}
                          onClick={() => reorderSection(sIdx, -1)}
                          aria-label={T("Move section up")}
                          title={T("Move section up")}
                        >
                          <ArrowUp size={13} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={sIdx === form.sections.length - 1}
                          onClick={() => reorderSection(sIdx, 1)}
                          aria-label={T("Move section down")}
                          title={T("Move section down")}
                        >
                          <ArrowDown size={13} aria-hidden="true" />
                        </button>
                      </span>
                    ) : null}
                  </div>
                  <small>{localDigits(fieldsCount(rtl, s.questionIds.length), language)}</small>
                  {s.questionIds.map((id, index) => {
                    const item = form.questions.find((row) => row.id === id)
                    if (!item) return null
                    return (
                      <div className="fb-question-row" key={id}>
                        <button
                          type="button"
                          className={activeQuestion === id ? "active" : ""}
                          style={rowButtonStyle(activeQuestion === id)}
                          onClick={() => { setActiveQuestion(id); setActiveSection(s.id) }}
                        >
                          <span>
                            {localDigits(String(index + 1).padStart(2, "0"), language)} · <bdi>{item.title[previewLanguage] || item.title.en}</bdi>
                          </span>
                          <small>{labelsT[item.type]}</small>
                        </button>
                        {!locked ? (
                          <span className="fb-reorder">
                            <button
                              type="button"
                              disabled={index === 0}
                              onClick={() => reorderQuestion(s.id, index, -1)}
                              aria-label={T("Move up")}
                              title={T("Move up")}
                            >
                              <ArrowUp size={13} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={index === s.questionIds.length - 1}
                              onClick={() => reorderQuestion(s.id, index, 1)}
                              aria-label={T("Move down")}
                              title={T("Move down")}
                            >
                              <ArrowDown size={13} aria-hidden="true" />
                            </button>
                          </span>
                        ) : null}
                      </div>
                    )
                  })}
                </div>
              ))}
              <button type="button" className="ib-secondary" disabled={locked} onClick={addSection}>
                <Plus size={14} aria-hidden="true" />
                {T("Add section")}
              </button>
              {section && (
                <button type="button" className="ib-secondary" disabled={locked} onClick={() => deleteSection(section.id)}>
                  <Trash2 size={14} aria-hidden="true" />
                  {T("Delete selected section")}
                </button>
              )}
              <label className="fb-field">
                {T("Add field type")}
                <select
                  value=""
                  disabled={locked}
                  onChange={(e) => { if (e.target.value) addQuestion(e.target.value as FieldType); e.target.value = "" }}
                >
                  <option value="">{T("Choose field…")}</option>
                  {FIELD_TYPES.filter((type) => RUNNER_FIELD_TYPES.includes(type)).map((type) => (
                    <option value={type} key={type}>{labelsT[type]}</option>
                  ))}
                </select>
              </label>
            </aside>
          ) : null}

          {preview ? (
            <main className="fb-editor" dir={previewLanguage === "ar" ? "rtl" : "ltr"}>
              <div className="fb-editor-heading">
                <div>
                  <span className="ib-kicker">{TP("LIVE PREVIEW")}</span>
                  <h2><bdi>{form.title[previewLanguage] || form.title.en}</bdi></h2>
                </div>
                <label className="fb-field">
                  {T("Preview language")}
                  <select value={previewLanguage} onChange={(event) => setPreviewLanguage(event.target.value as "en" | "ar")}>
                    <option value="en">{T("English · LTR")}</option>
                    <option value="ar">العربية · RTL</option>
                  </select>
                </label>
              </div>
              {form.sections.map((s) => (
                <section key={s.id}>
                  <h3><bdi>{s.title[previewLanguage] || s.title.en}</bdi></h3>
                  {(s.description[previewLanguage] || s.description.en) && (
                    <p><bdi>{s.description[previewLanguage] || s.description.en}</bdi></p>
                  )}
                  {s.questionIds.map((id) => {
                    const item = form.questions.find((row) => row.id === id)
                    if (!item || !visible.has(id)) return null
                    const previewId = `fb-preview-${id}`
                    const singleControl = item.type !== "instruction" && item.type !== "repeat_group" && item.type !== "attestation"
                    const answerErr = answers[id] !== undefined
                      ? localizeAnswerError({ ...item, required: runtimeStates[id]?.required ?? item.required }, answers[id], previewLanguage)
                      : undefined
                    return (
                      <div className="fb-preview-question" key={id}>
                        <label htmlFor={singleControl ? previewId : undefined}>
                          <bdi>{item.title[previewLanguage] || item.title.en}</bdi>
                          {runtimeStates[id]?.required && <b> *</b>}
                        </label>
                        {(item.help[previewLanguage] || item.help.en) ? (
                          <small><bdi>{item.help[previewLanguage] || item.help.en}</bdi></small>
                        ) : null}
                        {runtimeStates[id]?.evidenceRequired && (
                          <label className="fb-demo-control">
                            <span>{TP("Required evidence · local selection only")}</span>
                            <input
                              aria-label={`${TP("Evidence")}: ${item.title[previewLanguage] || item.title.en}`}
                              type="file"
                              multiple
                              accept="image/*,.pdf"
                              onChange={(event) => setEvidenceFiles((current) => ({ ...current, [id]: Array.from(event.target.files ?? []) }))}
                            />
                            {evidenceFiles[id]?.length ? (
                              <small>
                                {previewLanguage === "ar"
                                  ? localDigits(`تم اختيار ${evidenceFiles[id].length} ملف(ات) دليل؛ لن يتم رفعها أو حفظها.`, "ar")
                                  : `${evidenceFiles[id].length} evidence file(s) selected; not uploaded or saved.`}
                              </small>
                            ) : (
                              <small className="fb-error" role="alert">
                                {TP("Attach at least one evidence file to satisfy this requirement.")}
                              </small>
                            )}
                          </label>
                        )}
                        {previewControl(item, previewLanguage, previewId)}
                        {answerErr && <small className="fb-error" role="alert">{answerErr}</small>}
                      </div>
                    )
                  })}
                </section>
              ))}
              <section className="fb-score-preview" aria-label={TP("Local scoring preview")}>
                <h3>{TP("Local score")}</h3>
                <strong>{localScore.score == null ? TP("Not configured") : localDigits(`${localScore.score}%`, previewLanguage)}</strong>
                <p>
                  {TP("Local scoring formula")}{" "}
                  {previewLanguage === "ar"
                    ? localDigits(`${localScore.answered} إجابة؛ معاينة محلية فقط وليست درجة تدقيق.`, "ar")
                    : `${localScore.answered} answered; local preview only, not an audit score.`}
                </p>
              </section>
              <p className="fb-local-note">
                {TP("Preview responses are temporary and do not create an inspection record. Uploads are not stored.")}
              </p>
            </main>
          ) : (
            <main className="fb-editor">
              <fieldset className="fb-lock" disabled={locked}>
                {q ? (
                  <>
                    <div className="fb-editor-heading">
                      <div>
                        <span className="ib-kicker">{labelsT[q.type].toUpperCase()}</span>
                        <h2><bdi>{q.title[language] || q.title.en || T("Untitled question")}</bdi></h2>
                        <small className="platform-muted">{T("Question ID")}: <code dir="ltr">{q.id}</code></small>
                      </div>
                      <div className="fb-head-actions">
                        <button type="button" className="ib-small-icon" onClick={() => duplicateQuestion(q)} aria-label={T("Duplicate field")} title={T("Duplicate field")}>
                          <Copy size={15} aria-hidden="true" />
                        </button>
                        <button type="button" className="ib-small-icon danger" onClick={() => deleteQuestion(q.id)} aria-label={T("Delete field")}>
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                    <div className="fb-question-fields">
                      <label className="fb-field">
                        {T("English question")}
                        <input dir="ltr" value={q.title.en} onChange={(e) => updateQuestion(q.id, { title: { ...q.title, en: e.target.value } })} />
                      </label>
                      <label className="fb-field" lang="ar">
                        السؤال بالعربية
                        <input dir="rtl" value={q.title.ar} onChange={(e) => updateQuestion(q.id, { title: { ...q.title, ar: e.target.value } })} />
                      </label>
                      <label className="fb-field">
                        {T("English help text")}
                        <input dir="ltr" value={q.help.en} onChange={(e) => updateQuestion(q.id, { help: { ...q.help, en: e.target.value } })} />
                      </label>
                      <label className="fb-field" lang="ar">
                        مساعدة باللغة العربية
                        <input dir="rtl" value={q.help.ar} onChange={(e) => updateQuestion(q.id, { help: { ...q.help, ar: e.target.value } })} />
                      </label>
                      <label className="fb-check">
                        <input type="checkbox" checked={q.required} disabled={q.type === "instruction"} onChange={(e) => updateQuestion(q.id, { required: e.target.checked })} />
                        {T("Required answer")}
                      </label>
                      <label className="fb-field">
                        {T("Section")}
                        <select value={q.sectionId} onChange={(event) => moveQuestion(q.id, event.target.value)}>
                          {form.sections.map((item) => (
                            <option key={item.id} value={item.id}>{item.title[previewLanguage] || item.title.en}</option>
                          ))}
                        </select>
                      </label>
                      <div className="fb-choice-settings">
                        <h3>{T("Conditional behavior")}</h3>
                        <p>{T("Rules run against live Preview answers. Matching hide rules hide a field; when any show rule exists, at least one must match.")}</p>
                        {q.conditions.map((rule, index) => {
                          const source = form.questions.find((item) => item.id === rule.sourceQuestionId)
                          const compatible = source && ["integer", "decimal", "date", "time", "datetime"].includes(source.type)
                            ? ["equals", "not_equals", "greater_than", "less_than", "is_empty", "is_not_empty"]
                            : ["equals", "not_equals", ...(source && ["short_text", "long_text", "single_select", "multi_select"].includes(source.type) ? ["contains"] : []), "is_empty", "is_not_empty"]
                          const ruleNum = localDigits(String(index + 1), language)
                          return (
                            <div className="fb-choice" key={rule.id}>
                              <select
                                aria-label={`${T("Rule source question")} ${ruleNum}`}
                                value={rule.sourceQuestionId}
                                onChange={(event) =>
                                  updateQuestion(q.id, {
                                    conditions: q.conditions.map((item) => (item.id === rule.id ? { ...item, sourceQuestionId: event.target.value } : item)),
                                  })
                                }
                              >
                                <option value="">{T("Choose source")}</option>
                                {form.questions.filter((item) => item.id !== q.id).map((item) => (
                                  <option key={item.id} value={item.id}>{item.title[previewLanguage] || item.title.en}</option>
                                ))}
                              </select>
                              <select
                                aria-label={`${T("Rule operator")} ${ruleNum}`}
                                value={rule.operator}
                                onChange={(event) =>
                                  updateQuestion(q.id, {
                                    conditions: q.conditions.map((item) => (item.id === rule.id ? { ...item, operator: event.target.value } : item)),
                                  })
                                }
                              >
                                {compatible.map((operator) => <option key={operator} value={operator}>{T(operator)}</option>)}
                              </select>
                              {!["is_empty", "is_not_empty"].includes(rule.operator) && (
                                source?.type === "boolean" ? (
                                  <select
                                    aria-label={`${T("Rule comparison value")} ${ruleNum}`}
                                    value={String(rule.value)}
                                    onChange={(event) =>
                                      updateQuestion(q.id, {
                                        conditions: q.conditions.map((item) => (item.id === rule.id ? { ...item, value: event.target.value === "true" } : item)),
                                      })
                                    }
                                  >
                                    <option value="true">{T("True")}</option>
                                    <option value="false">{T("False")}</option>
                                  </select>
                                ) : source && ["single_select", "multi_select"].includes(source.type) ? (
                                  <select
                                    aria-label={`${T("Rule comparison value")} ${ruleNum}`}
                                    value={String(rule.value ?? "")}
                                    onChange={(event) =>
                                      updateQuestion(q.id, {
                                        conditions: q.conditions.map((item) => (item.id === rule.id ? { ...item, value: event.target.value } : item)),
                                      })
                                    }
                                  >
                                    {(source.config.choices ?? []).map((choice) => (
                                      <option key={choice.id} value={choice.id}>{choice.label[previewLanguage] || choice.label.en}</option>
                                    ))}
                                  </select>
                                ) : (
                                  <input
                                    aria-label={`${T("Rule comparison value")} ${ruleNum}`}
                                    type={
                                      source?.type === "date"
                                        ? "date"
                                        : source?.type === "time"
                                          ? "time"
                                          : source?.type === "datetime"
                                            ? "datetime-local"
                                            : source && ["integer", "decimal"].includes(source.type)
                                              ? "number"
                                              : "text"
                                    }
                                    value={String(rule.value ?? "")}
                                    onChange={(event) =>
                                      updateQuestion(q.id, {
                                        conditions: q.conditions.map((item) =>
                                          item.id === rule.id
                                            ? { ...item, value: source && ["integer", "decimal"].includes(source.type) ? Number(event.target.value) : event.target.value }
                                            : item,
                                        ),
                                      })
                                    }
                                  />
                                )
                              )}
                              <select
                                aria-label={`${T("Rule target question")} ${ruleNum}`}
                                value={rule.targetQuestionId}
                                onChange={(event) =>
                                  updateQuestion(q.id, {
                                    conditions: q.conditions.map((item) => (item.id === rule.id ? { ...item, targetQuestionId: event.target.value } : item)),
                                  })
                                }
                              >
                                {form.questions.map((item) => (
                                  <option key={item.id} value={item.id}>{item.title[previewLanguage] || item.title.en}</option>
                                ))}
                              </select>
                              <select
                                aria-label={`${T("Rule effect")} ${ruleNum}`}
                                value={rule.effect}
                                onChange={(event) =>
                                  updateQuestion(q.id, {
                                    conditions: q.conditions.map((item) => (item.id === rule.id ? { ...item, effect: event.target.value as typeof rule.effect } : item)),
                                  })
                                }
                              >
                                {["show", "hide", "require", "require_evidence"].map((effect) => (
                                  <option key={effect} value={effect}>{T(effect)}</option>
                                ))}
                              </select>
                              <button
                                type="button"
                                aria-label={`${T("Remove rule")} ${ruleNum}`}
                                onClick={() => updateQuestion(q.id, { conditions: q.conditions.filter((item) => item.id !== rule.id) })}
                              >
                                <X size={14} aria-hidden="true" />
                              </button>
                            </div>
                          )
                        })}
                        <button
                          type="button"
                          className="ib-secondary"
                          disabled={!form.questions.some((item) => item.id !== q.id)}
                          onClick={() => {
                            const source = form.questions.find((item) => item.id !== q.id)
                            if (source) {
                              updateQuestion(q.id, {
                                conditions: [...q.conditions, { id: newId("rule"), sourceQuestionId: source.id, operator: "equals", value: "", targetQuestionId: q.id, effect: "show" }],
                              })
                            }
                          }}
                        >
                          <Plus size={14} aria-hidden="true" />
                          {T("Add condition")}
                        </button>
                      </div>

                      {q.type === "integer" && <>{field(T("Minimum"), "min", "number")}{field(T("Maximum"), "max", "number")}</>}
                      {q.type === "decimal" && <>{field(T("Unit"), "unit")}{field(T("Precision"), "precision", "number")}{field(T("Minimum"), "min", "number")}{field(T("Maximum"), "max", "number")}</>}
                      {["short_text", "long_text"].includes(q.type) && (
                        <>
                          {field(T("Placeholder"), "placeholder")}
                          {q.type === "short_text" && field(T("Minimum length"), "minLength", "number")}
                          {field(T("Maximum length"), "maxLength", "number")}
                        </>
                      )}
                      {q.type === "boolean" && (
                        <>
                          <label className="fb-field">
                            {T("Yes label (English)")}
                            <input
                              dir="ltr"
                              value={String((q.config.yesLabel as { en?: string } | undefined)?.en ?? "Yes")}
                              onChange={(event) => updateQuestion(q.id, { config: { ...q.config, yesLabel: { ...((q.config.yesLabel as object) ?? {}), en: event.target.value } } })}
                            />
                          </label>
                          <label className="fb-field" lang="ar">
                            {T("Yes label (Arabic)")}
                            <input
                              dir="rtl"
                              value={String((q.config.yesLabel as { ar?: string } | undefined)?.ar ?? "نعم")}
                              onChange={(event) => updateQuestion(q.id, { config: { ...q.config, yesLabel: { ...((q.config.yesLabel as object) ?? {}), ar: event.target.value } } })}
                            />
                          </label>
                          <label className="fb-field">
                            {T("No label (English)")}
                            <input
                              dir="ltr"
                              value={String((q.config.noLabel as { en?: string } | undefined)?.en ?? "No")}
                              onChange={(event) => updateQuestion(q.id, { config: { ...q.config, noLabel: { ...((q.config.noLabel as object) ?? {}), en: event.target.value } } })}
                            />
                          </label>
                          <label className="fb-field" lang="ar">
                            {T("No label (Arabic)")}
                            <input
                              dir="rtl"
                              value={String((q.config.noLabel as { ar?: string } | undefined)?.ar ?? "لا")}
                              onChange={(event) => updateQuestion(q.id, { config: { ...q.config, noLabel: { ...((q.config.noLabel as object) ?? {}), ar: event.target.value } } })}
                            />
                          </label>
                          <label className="fb-field">
                            {T("Passing answer")}
                            <select
                              value={String(q.scoring.passValue ?? q.config.passValue ?? true)}
                              onChange={(event) => updateQuestion(q.id, { scoring: { ...q.scoring, passValue: event.target.value === "true" } })}
                            >
                              <option value="true">{T("Yes")}</option>
                              <option value="false">{T("No")}</option>
                            </select>
                          </label>
                        </>
                      )}
                      {q.type === "date" && <>{field(T("Minimum date"), "minDate", "date")}{field(T("Maximum date"), "maxDate", "date")}</>}
                      {q.type === "datetime" && (
                        <>
                          {field(T("Timezone (explicit label)"), "timezone", "text", "ltr")}
                          <label className="fb-field">
                            {T("Date-time semantics")}
                            <select value={val(q, "meaning", "absolute_instant")} onChange={(event) => updateQuestion(q.id, { config: { ...q.config, meaning: event.target.value } })}>
                              <option value="absolute_instant">{T("Absolute instant")}</option>
                              <option value="local_datetime">{T("Local wall time")}</option>
                            </select>
                          </label>
                        </>
                      )}
                      {q.type === "time" && (
                        <>
                          <label className="fb-field">
                            {T("Time format")}
                            <select value={val(q, "format", "24h")} onChange={(event) => updateQuestion(q.id, { config: { ...q.config, format: event.target.value } })}>
                              <option value="24h">{T("24-hour")}</option>
                              <option value="12h">{T("12-hour display (24-hour stored)")}</option>
                            </select>
                          </label>
                          {field(T("Time semantics"), "meaning")}
                        </>
                      )}
                      {q.type === "barcode_qr" && <>{field(T("Pattern (regular expression)"), "pattern", "text", "ltr")}{field(T("Maximum length"), "maxLength", "number")}</>}
                      {q.type === "gps" && <div className="fb-instruction">{T("Manual latitude and longitude entry only. Device location is not requested.")}</div>}
                      {q.type === "single_select" || q.type === "multi_select" ? (
                        <div className="fb-choice-settings">
                          <h3>{T("Choices")}</h3>
                          {(q.config.choices ?? []).map((choice, index) => {
                            const choiceNum = localDigits(String(index + 1), language)
                            return (
                              <div className="fb-choice" key={choice.id}>
                                <input
                                  dir="ltr"
                                  aria-label={`${T("Choice English label")} ${choiceNum}`}
                                  value={choice.label.en}
                                  onChange={(e) =>
                                    updateQuestion(q.id, {
                                      config: { ...q.config, choices: q.config.choices!.map((item) => (item.id === choice.id ? { ...item, label: { ...item.label, en: e.target.value } } : item)) },
                                    })
                                  }
                                />
                                <input
                                  dir="rtl"
                                  aria-label={`${T("Choice Arabic label")} ${choiceNum}`}
                                  value={choice.label.ar}
                                  onChange={(e) =>
                                    updateQuestion(q.id, {
                                      config: { ...q.config, choices: q.config.choices!.map((item) => (item.id === choice.id ? { ...item, label: { ...item.label, ar: e.target.value } } : item)) },
                                    })
                                  }
                                />
                                <input
                                  dir="ltr"
                                  aria-label={`${T("Choice score")} ${choiceNum}`}
                                  type="number"
                                  value={choice.score ?? ""}
                                  onChange={(event) =>
                                    updateQuestion(q.id, {
                                      config: {
                                        ...q.config,
                                        choices: q.config.choices!.map((item) => (item.id === choice.id ? { ...item, score: event.target.value === "" ? null : Number(event.target.value) } : item)),
                                      },
                                    })
                                  }
                                />
                                <label>
                                  <input
                                    type="checkbox"
                                    checked={choice.finding}
                                    onChange={(event) =>
                                      updateQuestion(q.id, {
                                        config: { ...q.config, choices: q.config.choices!.map((item) => (item.id === choice.id ? { ...item, finding: event.target.checked } : item)) },
                                      })
                                    }
                                  />
                                  {T("Finding")}
                                </label>
                                <button
                                  type="button"
                                  onClick={() => updateQuestion(q.id, { config: { ...q.config, choices: q.config.choices!.filter((item) => item.id !== choice.id) } })}
                                  aria-label={T("Remove choice")}
                                >
                                  <X size={14} aria-hidden="true" />
                                </button>
                              </div>
                            )
                          })}
                          <button
                            type="button"
                            className="ib-secondary"
                            onClick={() =>
                              updateQuestion(q.id, {
                                config: { ...q.config, choices: [...(q.config.choices ?? []), { id: newId("choice"), label: { en: "New choice", ar: "خيار جديد" }, score: null, finding: false }] },
                              })
                            }
                          >
                            <Plus size={14} aria-hidden="true" />
                            {T("Add choice")}
                          </button>
                        </div>
                      ) : null}

                      {q.type === "repeat_group" && (
                        <>
                          {field(T("Minimum rows"), "minRows", "number")}
                          {field(T("Maximum rows"), "maxRows", "number")}
                          <div className="fb-choice-settings">
                            <h3>{T("Child fields")}</h3>
                            {(q.config.children ?? []).map((child, index) => {
                              const childNum = localDigits(String(index + 1), language)
                              return (
                                <div className="fb-choice" key={child.id}>
                                  <select
                                    aria-label={`${T("Child field type")} ${childNum}`}
                                    value={child.type}
                                    onChange={(event) =>
                                      updateQuestion(q.id, {
                                        config: { ...q.config, children: q.config.children!.map((item) => (item.id === child.id ? { ...item, type: event.target.value as ChildField["type"] } : item)) },
                                      })
                                    }
                                  >
                                    {["short_text", "long_text", "integer", "decimal", "date", "boolean"].map((type) => (
                                      <option key={type} value={type}>{labelsT[type as FieldType]}</option>
                                    ))}
                                  </select>
                                  <input
                                    dir="ltr"
                                    aria-label={`${T("Child English label")} ${childNum}`}
                                    value={child.label.en}
                                    onChange={(event) =>
                                      updateQuestion(q.id, {
                                        config: { ...q.config, children: q.config.children!.map((item) => (item.id === child.id ? { ...item, label: { ...item.label, en: event.target.value } } : item)) },
                                      })
                                    }
                                  />
                                  <input
                                    dir="rtl"
                                    aria-label={`${T("Child Arabic label")} ${childNum}`}
                                    value={child.label.ar}
                                    onChange={(event) =>
                                      updateQuestion(q.id, {
                                        config: { ...q.config, children: q.config.children!.map((item) => (item.id === child.id ? { ...item, label: { ...item.label, ar: event.target.value } } : item)) },
                                      })
                                    }
                                  />
                                  <label>
                                    <input
                                      type="checkbox"
                                      checked={child.required}
                                      onChange={(event) =>
                                        updateQuestion(q.id, {
                                          config: { ...q.config, children: q.config.children!.map((item) => (item.id === child.id ? { ...item, required: event.target.checked } : item)) },
                                        })
                                      }
                                    />
                                    {T("Required")}
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() => updateQuestion(q.id, { config: { ...q.config, children: q.config.children!.filter((item) => item.id !== child.id) } })}
                                    aria-label={`${T("Remove child field")} ${childNum}`}
                                  >
                                    <X size={14} aria-hidden="true" />
                                  </button>
                                </div>
                              )
                            })}
                            <button
                              type="button"
                              className="ib-secondary"
                              onClick={() =>
                                updateQuestion(q.id, {
                                  config: {
                                    ...q.config,
                                    children: [...(q.config.children ?? []), { id: newId("child"), type: "short_text", label: { en: "New child field", ar: "حقل فرعي" }, required: false, config: {} }],
                                  },
                                })
                              }
                            >
                              <Plus size={14} aria-hidden="true" />
                              {T("Add child field")}
                            </button>
                          </div>
                          <div className="fb-instruction">{T("Repeating rows count as one answerable question. Preview only.")}</div>
                        </>
                      )}

                      {q.type === "photo" || q.type === "file" ? (
                        <>
                          {field(T("Maximum file size (bytes)"), "maxBytes", "number")}
                          {field(T("Maximum files"), "maxFiles", "number")}
                          <div className="fb-instruction">{T("Local selection preview only; no secure storage or upload service is connected.")}</div>
                        </>
                      ) : null}

                      {q.type === "calculated" && (
                        <>
                          <label className="fb-field">
                            {T("Safe arithmetic formula")}
                            <input
                              dir="ltr"
                              value={val(q, "formula")}
                              placeholder={T("e.g. {{question-id}} + 4")}
                              onChange={(e) =>
                                updateQuestion(q.id, {
                                  config: {
                                    ...q.config,
                                    formula: e.target.value,
                                    dependencies: [...new Set([...((q.config.dependencies as string[]) ?? []), ...(e.target.value.match(/\{\{([^}]+)\}\}/g) ?? []).map((part) => part.slice(2, -2))])],
                                  },
                                })
                              }
                            />
                          </label>
                          <div className="fb-instruction">{T("Only numeric fields and arithmetic are intended; arbitrary code is never evaluated.")}</div>
                        </>
                      )}

                      {q.type === "attestation" && (
                        <>
                          <label className="fb-field">
                            {T("Acknowledgment (English)")}
                            <textarea
                              dir="ltr"
                              value={String((q.config.statement as { en?: string })?.en ?? "")}
                              onChange={(event) => updateQuestion(q.id, { config: { ...q.config, statement: { ...((q.config.statement as object) ?? {}), en: event.target.value } } })}
                            />
                          </label>
                          <label className="fb-field" lang="ar">
                            الإقرار بالعربية
                            <textarea
                              dir="rtl"
                              value={String((q.config.statement as { ar?: string })?.ar ?? "")}
                              onChange={(event) => updateQuestion(q.id, { config: { ...q.config, statement: { ...((q.config.statement as object) ?? {}), ar: event.target.value } } })}
                            />
                          </label>
                        </>
                      )}

                      {q.type === "instruction" && (
                        <>
                          <label className="fb-field">
                            {T("Instruction (English)")}
                            <textarea
                              dir="ltr"
                              value={String((q.config.content as { en?: string })?.en ?? "")}
                              onChange={(event) => updateQuestion(q.id, { config: { ...q.config, content: { ...((q.config.content as object) ?? {}), en: event.target.value } } })}
                            />
                          </label>
                          <label className="fb-field" lang="ar">
                            التعليمات بالعربية
                            <textarea
                              dir="rtl"
                              value={String((q.config.content as { ar?: string })?.ar ?? "")}
                              onChange={(event) => updateQuestion(q.id, { config: { ...q.config, content: { ...((q.config.content as object) ?? {}), ar: event.target.value } } })}
                            />
                          </label>
                        </>
                      )}

                      {q.type === "location" && field(T("Location prompt"), "placeholder")}
                      {q.type === "reference" && (
                        <>
                          <label className="fb-field">
                            {T("Allowed record types (comma separated)")}
                            <input
                              dir="ltr"
                              value={((q.config.recordTypes as string[]) ?? []).join(", ")}
                              onChange={(event) => updateQuestion(q.id, { config: { ...q.config, recordTypes: event.target.value.split(",").map((item) => item.trim()).filter(Boolean) } })}
                            />
                          </label>
                          <label className="fb-check">
                            <input
                              type="checkbox"
                              checked={q.config.workspaceScoped !== false}
                              onChange={(event) => updateQuestion(q.id, { config: { ...q.config, workspaceScoped: event.target.checked } })}
                            />
                            {T("Limit references to this workspace (preview setting)")}
                          </label>
                        </>
                      )}
                      {q.type === "user" && (
                        <label className="fb-check">
                          <input type="checkbox" checked={q.config.activeOnly !== false} onChange={(event) => updateQuestion(q.id, { config: { ...q.config, activeOnly: event.target.checked } })} />
                          {T("Active users only")}
                        </label>
                      )}
                      {q.type === "site" && (
                        <label className="fb-check">
                          <input type="checkbox" checked={q.config.workspaceScoped !== false} onChange={(event) => updateQuestion(q.id, { config: { ...q.config, workspaceScoped: event.target.checked } })} />
                          {T("Limit sites to this workspace (preview setting)")}
                        </label>
                      )}
                      {q.type === "multi_select" && (
                        <label className="fb-field">
                          {T("Selection scoring policy")}
                          <select value={String(q.config.countPolicy ?? "each_choice")} onChange={(event) => updateQuestion(q.id, { config: { ...q.config, countPolicy: event.target.value } })}>
                            <option value="each_choice">{T("Score each selected choice")}</option>
                            <option value="best_choice">{T("Use highest selected choice")}</option>
                          </select>
                        </label>
                      )}
                      {(q.type === "photo" || q.type === "file") && (
                        <label className="fb-field">
                          {T("Accepted MIME types (comma separated)")}
                          <input
                            dir="ltr"
                            value={((q.config.mimeTypes as string[]) ?? []).join(", ")}
                            onChange={(event) => updateQuestion(q.id, { config: { ...q.config, mimeTypes: event.target.value.split(",").map((item) => item.trim()).filter(Boolean) } })}
                          />
                        </label>
                      )}
                      {q.type === "calculated" && (
                        <>
                          <label className="fb-field">
                            {T("Decimal precision")}
                            <input
                              dir="ltr"
                              type="number"
                              min="0"
                              max="10"
                              value={Number(q.config.precision ?? 2)}
                              onChange={(event) => updateQuestion(q.id, { config: { ...q.config, precision: Number(event.target.value) } })}
                            />
                          </label>
                          <label className="fb-field">
                            {T("Rounding method")}
                            <select value={String(q.config.rounding ?? "half_up")} onChange={(event) => updateQuestion(q.id, { config: { ...q.config, rounding: event.target.value } })}>
                              <option value="half_up">{T("Half up")}</option>
                              <option value="half_even">{T("Half even")}</option>
                              <option value="truncate">{T("Truncate")}</option>
                            </select>
                          </label>
                        </>
                      )}
                      {q.type === "signature" && field(T("Preview notice"), "notice")}
                      {q.type !== "instruction" && (
                        <>
                          <label className="fb-check">
                            <input type="checkbox" checked={q.scoring.naAllowed} onChange={(event) => updateQuestion(q.id, { scoring: { ...q.scoring, naAllowed: event.target.checked } })} />
                            {T("Allow N/A in scoring")}
                          </label>
                          <label className="fb-check">
                            <input type="checkbox" checked={q.scoring.unknownAllowed} onChange={(event) => updateQuestion(q.id, { scoring: { ...q.scoring, unknownAllowed: event.target.checked } })} />
                            {T("Allow Unknown in scoring")}
                          </label>
                        </>
                      )}
                      <label className="fb-field">
                        {T("Score weight")}
                        <input
                          dir="ltr"
                          type="number"
                          min="0"
                          step="any"
                          value={q.scoring.weight}
                          onChange={(e) => updateQuestion(q.id, { scoring: { ...q.scoring, weight: Number(e.target.value) } })}
                        />
                      </label>
                      <label className="fb-check">
                        <input type="checkbox" checked={q.scoring.included} onChange={(e) => updateQuestion(q.id, { scoring: { ...q.scoring, included: e.target.checked } })} />
                        {T("Include in local scoring preview")}
                      </label>
                    </div>
                    <div className="fb-answer-preview">
                      <strong>{T("Answer control preview")}</strong>
                      {previewControl(q, language, `fb-answer-${q.id}`)}
                    </div>
                  </>
                ) : section ? (
                  <>
                    <div className="fb-editor-heading">
                      <h2>{T("Section settings")}</h2>
                    </div>
                    <div className="fb-question-fields">
                      <label className="fb-field">
                        {T("English section title")}
                        <input
                          dir="ltr"
                          value={section.title.en}
                          onChange={(event) => updateForm({ ...form, sections: form.sections.map((item) => (item.id === section.id ? { ...item, title: { ...item.title, en: event.target.value } } : item)) })}
                        />
                      </label>
                      <label className="fb-field" lang="ar">
                        عنوان القسم بالعربية
                        <input
                          dir="rtl"
                          value={section.title.ar}
                          onChange={(event) => updateForm({ ...form, sections: form.sections.map((item) => (item.id === section.id ? { ...item, title: { ...item.title, ar: event.target.value } } : item)) })}
                        />
                      </label>
                      <label className="fb-field">
                        {T("English description")}
                        <textarea
                          dir="ltr"
                          value={section.description.en}
                          onChange={(event) => updateForm({ ...form, sections: form.sections.map((item) => (item.id === section.id ? { ...item, description: { ...item.description, en: event.target.value } } : item)) })}
                        />
                      </label>
                      <label className="fb-field" lang="ar">
                        الوصف بالعربية
                        <textarea
                          dir="rtl"
                          value={section.description.ar}
                          onChange={(event) => updateForm({ ...form, sections: form.sections.map((item) => (item.id === section.id ? { ...item, description: { ...item.description, ar: event.target.value } } : item)) })}
                        />
                      </label>
                      <p className="fb-instruction">{T("New questions are added to this selected section.")}</p>
                    </div>
                  </>
                ) : (
                  <div className="forms-empty">
                    <Plus size={22} aria-hidden="true" />
                    <strong>{T("Select or add a field")}</strong>
                    <span>{T("Author reusable forms without site or inspector scheduling.")}</span>
                  </div>
                )}
              </fieldset>
            </main>
          )}
        </div>

        {notice && (
          <p className={`forms-notice${noticeErr ? " forms-notice-error" : ""}`} role={noticeErr ? "alert" : "status"}>
            {notice}
          </p>
        )}

        <footer className="fb-footer">
          <span>
            {rtl
              ? localDigits(`${arQuestions(answerableCount(form))} للإجابة · ${arSections(form.sections.length)} · المراجعة ${form.revision}`, "ar")
              : `${answerableCount(form)} answerable ${answerableCount(form) === 1 ? "question" : "questions"} · ${form.sections.length} ${form.sections.length === 1 ? "section" : "sections"} · revision ${form.revision}`}
          </span>
          <button type="button" className="ib-secondary" onClick={requestClose}>{T("Close")}</button>
        </footer>
      </section>
    </div>
  )
}
