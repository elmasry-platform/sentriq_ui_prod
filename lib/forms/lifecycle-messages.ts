// EN/AR strings for the template lifecycle. Arabic is a DRAFT for native review. Uses localDigits so AR_DIGITS decides the digits.
import type { LifecycleErrorCode, LifecycleEventType, LifecycleState } from "./lifecycle.ts"
import { localDigits } from "../sentriq/format.ts"
export type Lang = "en" | "ar"

const errors: Record<LifecycleErrorCode, { en: string; ar: string }> = {
  form_locked_in_approval: { en: "Sent for approval. Editing is locked until the approver decides.", ar: "أُرسل للاعتماد. التعديل مقفل حتى يقرر المعتمد." },
  form_status_transition_not_allowed: { en: "This action is not allowed in the current state.", ar: "هذا الإجراء غير متاح في الحالة الحالية." },
  form_return_reason_required: { en: "Write a reason of at least 5 characters.", ar: "اكتب سببًا لا يقل عن 5 أحرف." },
  form_change_note_required: { en: "Write a change note of at least 5 characters.", ar: "اكتب ملاحظة التغيير في 5 أحرف على الأقل." },
  form_reason_required: { en: "Write a reason of at least 5 characters.", ar: "اكتب سببًا لا يقل عن 5 أحرف." },
  form_approver_must_differ_from_author: { en: "You wrote or sent this template. Another person must approve it.", ar: "أنت كتبت هذا النموذج أو أرسلته. يجب أن يعتمده شخص آخر." },
  form_no_independent_reviewer: { en: "No other reviewer is assigned. Ask an admin to assign one. This template cannot be published until then.", ar: "لا يوجد مراجع آخر معيّن. اطلب من المسؤول تعيين مراجع. لا يمكن نشر هذا النموذج قبل ذلك." },
  form_publish_requires_approval: { en: "Send it for approval first.", ar: "أرسله للاعتماد أولًا." },
  form_validation_failed: { en: "Fix the problems listed, then send it.", ar: "أصلح المشكلات المذكورة ثم أرسله." },
  form_retired: { en: "This template is retired. Un-retire it to edit.", ar: "هذا النموذج موقوف. تراجع عن إيقافه للتعديل." },
  form_unretire_not_permitted: { en: "You are not allowed to un-retire this template.", ar: "ليست لديك صلاحية لإلغاء إيقاف هذا النموذج." },
  form_unretire_version_mismatch: { en: "This template has no published version to go back to, or it changed. Reload and try again.", ar: "لا توجد نسخة منشورة سابقة لهذا النموذج للعودة إليها، أو أنه تغيّر. أعد التحميل وحاول مرة أخرى." },
  no_permission: { en: "You don't have permission for this.", ar: "ليست لديك صلاحية لهذا الإجراء." },
}
export const lifecycleError = (code: LifecycleErrorCode, lang: Lang) => localDigits(errors[code][lang], lang)

/** History line per event. The server logs un-retire as status "published" with summary.event = "unretired": it must read "Un-retired", not "Published". */
export const eventLabel: Record<LifecycleEventType, { en: string; ar: string }> = {
  created: { en: "Created", ar: "أُنشئ" }, edited: { en: "Edited (new version)", ar: "عُدّل (نسخة جديدة)" }, submitted: { en: "Sent for approval", ar: "أُرسل للاعتماد" }, withdrawn: { en: "Withdrawn", ar: "سُحب" },
  returned: { en: "Returned for changes", ar: "أُعيد للتعديل" }, approved: { en: "Approved", ar: "اعتُمد" }, published: { en: "Published", ar: "نُشر" }, retired: { en: "Retired", ar: "أُوقف" },
  unretired: { en: "Un-retired", ar: "أُلغي إيقافه" }, cloned: { en: "Cloned", ar: "نُسخ" }, preview_opened: { en: "Preview opened", ar: "فُتحت المعاينة" },
}
/** The label for a server History row: status + summary.event. summary.event wins when it is a known name. */
export const historyLabel = (status: string, summaryEvent?: string): { en: string; ar: string } =>
  (summaryEvent && (eventLabel as Record<string, { en: string; ar: string }>)[summaryEvent]) || (eventLabel as Record<string, { en: string; ar: string }>)[status] || { en: status, ar: status }
export const historyTitle = { en: "History", ar: "السجل" }
export const stateLabel: Record<LifecycleState, { en: string; ar: string }> = {
  draft: { en: "Draft", ar: "مسودة" }, in_approval: { en: "In approval", ar: "بانتظار الاعتماد" }, published: { en: "Published", ar: "منشور" }, retired: { en: "Retired", ar: "موقوف" },
}
export const lockBanner: Partial<Record<LifecycleState, { en: string; ar: string }>> = {
  in_approval: errors.form_locked_in_approval,
  published: { en: "Published templates can't be edited. Your changes go into a new version.", ar: "لا يمكن تعديل النماذج المنشورة. تعديلاتك تنتقل إلى نسخة جديدة." },
}
export const ui = {
  send: { en: "Send for approval", ar: "أرسل للاعتماد" }, withdraw: { en: "Withdraw", ar: "اسحب" }, approve: { en: "Approve and publish", ar: "اعتمد وانشر" },
  returnBtn: { en: "Return", ar: "أعِد" }, retire: { en: "Retire", ar: "أوقِف" }, unretire: { en: "Un-retire", ar: "تراجع عن الإيقاف" }, retireWhy: { en: "Reason for retiring (at least 5 characters). New assignments stop. Existing inspections stay.", ar: "سبب الإيقاف (5 أحرف على الأقل). تتوقف التكليفات الجديدة وتبقى التفتيشات الحالية." }, cancel: { en: "Cancel", ar: "إلغاء" }, clone: { en: "Clone", ar: "انسخ" },
  openPreview: { en: "Open preview", ar: "افتح المعاينة" }, previewNote: { en: "Optional. Opening it is logged and never blocks approval.", ar: "اختيارية. فتحها يُسجَّل ولا يمنع الاعتماد." },
  changeNote: { en: "Change note", ar: "ملاحظة التغيير" }, reason: { en: "Reason", ar: "السبب" }, diffTitle: { en: "What changed", ar: "ما الذي تغير" },
  noChange: { en: "No changes from the published version.", ar: "لا تغييرات عن النسخة المنشورة." },
  sectionChanged: { en: "section changed", ar: "تغيّر القسم" }, titleChanged: { en: "Form title changed", ar: "تغيّر عنوان النموذج" }, problems: { en: "Fix before sending", ar: "أصلح قبل الإرسال" },
  newForm: { en: "New form", ar: "نموذج جديد" },
  authoring: { en: "Reusable template authoring · local browser storage", ar: "إنشاء نموذج قابل لإعادة الاستخدام · تخزين محلي في المتصفح" },
  sectionSettings: { en: "Section settings", ar: "إعدادات القسم" },
  compareBtn: { en: "Compare versions", ar: "قارن الإصدارات" }, compareNeedTwo: { en: "Needs two published versions", ar: "تحتاج إصدارين منشورين" }, compareOnlyOne: { en: "Only one published version so far. Compare opens when there are two.", ar: "يوجد إصدار منشور واحد فقط. تتاح المقارنة عند وجود إصدارين." }, compareFrom: { en: "From", ar: "من" }, compareTo: { en: "To", ar: "إلى" }, compareClose: { en: "Close", ar: "إغلاق" }, compareSame: { en: "No differences between these versions.", ar: "لا فروقات بين هذين الإصدارين." }, compareSameVersion: { en: "Pick two different versions.", ar: "اختر إصدارين مختلفين." }, compareNote: { en: "Shows differences only. Question order is not a difference.", ar: "تظهر الفروقات فقط. ترتيب الأسئلة ليس فرقاً." },
  added: { en: "added", ar: "أُضيف" }, removed: { en: "removed", ar: "حُذف" }, changed: { en: "changed", ar: "تغيّر" },
  fields: { label: { en: "label", ar: "النص" }, type: { en: "type", ar: "النوع" }, options: { en: "options", ar: "الخيارات" }, score: { en: "score", ar: "الدرجة" }, rules: { en: "rules", ar: "القواعد" }, required: { en: "required", ar: "إلزامي" }, settings: { en: "settings", ar: "الإعدادات" } },
}
export const t = (m: { en: string; ar: string }, lang: Lang) => localDigits(m[lang], lang)

/** Known English validation messages -> localized text. Unknown ones stay English. */
export function localizeValidation(message: string, lang: Lang): string {
  if (/^review_stages_invalid/.test(message)) return reviewStagesError(lang) // never show the raw code (G-4)
  if (lang === "en") return message
  const exact: Record<string, string> = {
    "Add a form title.": "أضف عنوانًا للنموذج.", "Add at least one answerable question.": "أضف سؤالًا واحدًا قابلًا للإجابة على الأقل.",
    "Question IDs must be unique.": "يجب أن تكون معرّفات الأسئلة فريدة.", "Question must belong to an existing section.": "يجب أن ينتمي السؤال إلى قسم موجود.",
    "Question is missing from its section structure.": "السؤال غير موجود في بنية قسمه.",
  }
  if (exact[message]) return exact[message]
  if (/^review_stages_invalid/.test(message)) return reviewStagesError("ar")
  if (/cannot exceed 150/.test(message)) return localDigits("لا يمكن أن يتجاوز النموذج 150 سؤالًا قابلًا للإجابة.", "ar")
  if (/^Formula/.test(message)) return "الصيغة تشير إلى سؤال غير صالح."
  return message
}
/** "This form has 151 answerable questions. Remove 1 to publish (150 max)." */
export const overLimitMessage = (count: number, max: number, lang: Lang) => lang === "en"
  ? `This form has ${count} answerable questions. Remove ${count - max} to publish (${max} max).`
  : localDigits(`في هذا النموذج ${count} سؤالًا قابلًا للإجابة. احذف ${count - max} للنشر (الحد ${max}).`, "ar")

/** Same words as the DB error review_stages_invalid. Arabic is a draft for native review. */
export const reviewStagesError = (lang: Lang) => lang === "ar" ? "عدد مراحل المراجعة يجب أن يكون رقمًا صحيحًا من 0 إلى 3." : "Review stages must be a whole number from 0 to 3."
export const reviewStagesText = {
  label: { en: "Review stages", ar: "مراحل المراجعة" },
  hint: { en: "0 means the inspection closes on submit. It is fixed when you publish. A critical finding goes to the Default Reviewer (a final reviewer for the site who is not the inspector). If there is none, sending is blocked.", ar: "٠ يعني أن التفتيش يُغلق عند الإرسال. يتثبت عند النشر. الملاحظة الحرجة تذهب إلى المراجع الافتراضي (مراجع نهائي للموقع وليس المفتش). إذا لم يوجد، يُمنع الإرسال." },
}
