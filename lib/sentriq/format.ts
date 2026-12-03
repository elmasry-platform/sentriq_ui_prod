import { AR_DIGITS, ASSIGNMENT_TIMEZONE_FALLBACK } from "../inspections/policy.ts"
export type Language = "en" | "ar"

// One digit rule everywhere, set by AR_DIGITS in policy.ts. "ar-EG" gives Arabic-Indic digits; plain "ar" gives western digits.
export const locale = (language: Language) => (language === "ar" ? (AR_DIGITS === "arabic_indic" ? "ar-EG" : "ar") : "en")
const ARABIC_INDIC = "٠١٢٣٤٥٦٧٨٩"
/** Turn Latin digits in a text into Arabic-Indic digits for the Arabic UI. Other text is untouched. */
/** Typed or pasted digits in any script (Arabic-Indic U+0660-0669, Persian U+06F0-06F9) to ASCII. Run on input BEFORE validation, counting and storage. Never changes other text. */
export const normalizeDigits = (text: string) => text.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) & 0xf))
/** For numeric, date, time and coordinate fields: digits to ASCII, Arabic decimal mark (U+066B) to ".", Arabic thousands mark (U+066C) removed, Arabic comma (U+060C) to ",". Before validation and storage. */
export const normalizeNumberInput = (text: string) => normalizeDigits(text).replace(/\u066B/g, ".").replace(/\u066C/g, "").replace(/\u060C/g, ",")
/** Question types whose typed text is normalized. Free text (names, notes, descriptions) is never changed. */
export const NORMALIZED_INPUT_TYPES = ["integer", "decimal", "gps", "date", "time", "datetime", "calculated"]
/** Display: English always shows 0123. Arabic shows Arabic-Indic when AR_DIGITS says so. Codes and ids are not passed through this (they stay ASCII). */
export const localDigits = (text: string, language: Language) => {
  const ascii = normalizeDigits(text)
  return language === "ar" && AR_DIGITS === "arabic_indic" ? ascii.replace(/[0-9]/g, (digit) => ARABIC_INDIC[Number(digit)]) : ascii
}

export function formatDate(value: string | undefined, language: Language, options: Intl.DateTimeFormatOptions = { dateStyle: "medium" }) {
  if (!value) return "—"
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat(locale(language), options).format(date)
}
/** A due date is a day in the assignment's saved time zone, shown the same on every phone. */
export const formatDueDate = (value: string | undefined, language: Language, tz: string = ASSIGNMENT_TIMEZONE_FALLBACK) => value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? formatDate(`${value}T12:00:00Z`, language, { dateStyle: "medium", timeZone: "UTC" }) : formatDate(value, language, { dateStyle: "medium", timeZone: tz })
export const formatDateTime = (value: string | undefined, language: Language) => formatDate(value, language, { dateStyle: "medium", timeStyle: "short" })
export const formatTime = (value: string | undefined, language: Language, tz?: string) => formatDate(value, language, { timeStyle: "short", ...(tz ? { timeZone: tz } : {}) })
export const formatPercent = (fraction: number, language: Language) => new Intl.NumberFormat(locale(language), { style: "percent", maximumFractionDigits: 0 }).format(fraction)
export const formatNumber = (value: number, language: Language) => new Intl.NumberFormat(locale(language)).format(value)

type Forms = { zero?: string; one: string; two?: string; few?: string; many?: string; other: string }
const plurals: Record<"en" | "ar", Record<string, Forms>> = {
  en: {
    finding: { one: "finding", other: "findings" },
    question: { one: "question", other: "questions" },
    section: { one: "section", other: "sections" },
    action: { one: "action", other: "actions" },
    inspection: { one: "inspection", other: "inspections" },
    day: { one: "day", other: "days" },
    answer: { one: "answer", other: "answers" },
  },
  ar: {
    finding: { zero: "لا ملاحظات", one: "ملاحظة واحدة", two: "ملاحظتان", few: "ملاحظات", many: "ملاحظة", other: "ملاحظة" },
    question: { zero: "لا أسئلة", one: "سؤال واحد", two: "سؤالان", few: "أسئلة", many: "سؤالًا", other: "سؤال" },
    section: { zero: "لا أقسام", one: "قسم واحد", two: "قسمان", few: "أقسام", many: "قسمًا", other: "قسم" },
    action: { zero: "لا إجراءات", one: "إجراء واحد", two: "إجراءان", few: "إجراءات", many: "إجراءً", other: "إجراء" },
    inspection: { zero: "لا تفتيشات", one: "تفتيش واحد", two: "تفتيشان", few: "تفتيشات", many: "تفتيشًا", other: "تفتيش" },
    day: { zero: "أقل من يوم", one: "يوم واحد", two: "يومان", few: "أيام", many: "يومًا", other: "يوم" },
    answer: { zero: "لا إجابات", one: "إجابة واحدة", two: "إجابتان", few: "إجابات", many: "إجابة", other: "إجابة" },
  },
}

/** "1 finding", "2 findings", and the six Arabic plural categories ("ملاحظتان", "3 ملاحظات", ...). */
export function plural(language: Language, noun: keyof typeof plurals.en, count: number) {
  const forms = plurals[language][noun]
  const category = new Intl.PluralRules(locale(language)).select(count) as keyof Forms
  const word = forms[category] ?? forms.other
  const number = formatNumber(count, language)
  if (language === "en") return `${number} ${word}`
  // Arabic zero / one / two forms already contain the quantity.
  return category === "zero" || category === "one" || category === "two" ? word : `${number} ${word}`
}

const stageNames = {
  en: { reviewer_1: "Reviewer 1", reviewer_2: "Reviewer 2", final_reviewer: "Final reviewer", completed: "Completed" },
  ar: { reviewer_1: "المراجع الأول", reviewer_2: "المراجع الثاني", final_reviewer: "المراجع النهائي", completed: "مكتمل" },
} as const
export function stageLabel(language: Language, stage: string | null | undefined) {
  if (!stage) return "—"
  return (stageNames[language] as Record<string, string>)[stage] ?? stage.replaceAll("_", " ")
}
export const completedLabel = (language: Language) => stageNames[language].completed

const errorText: Record<Language, Record<string, string>> = {
  en: {
    STALE_REVISION: "This record was changed by someone else. Reload the latest version to continue.",
    NOT_FOUND: "This record could not be found.",
    NOT_EDITABLE: "Only a draft or returned inspection can be edited.",
    NOT_WAITING_FOR_REVIEW: "This inspection is not waiting for review.",
    REASON_REQUIRED: "Enter a reason of at least 5 characters.",
    WRONG_STAGE: "This inspection is waiting for a different review stage.",
    SELF_REVIEW: "You cannot review an inspection that you carried out.",
    ALREADY_REVIEWED: "You already approved an earlier stage of this inspection.",
    INVALID_TRANSITION: "This status change is not allowed.",
    NOT_OWNER: "Only the action owner can do this.",
    NOT_VERIFIER: "Only a verifier can close or return an action.",
    SELF_VERIFY: "The action owner cannot verify their own action.",
    STORAGE_UNREADABLE: "Saved data could not be read. It has not been overwritten.",
    STORAGE_FAILED: "Your changes could not be saved in this browser.",
    NO_REAL_CHANGE: "Nothing was really corrected. Change a flagged question before sending again. A note alone is not enough.",
    UNKNOWN: "Something went wrong. Please try again.",
  },
  ar: {
    STALE_REVISION: "تم تغيير هذا السجل بواسطة شخص آخر. أعد تحميل أحدث نسخة للمتابعة.",
    NOT_FOUND: "تعذر العثور على هذا السجل.",
    NOT_EDITABLE: "يمكن تعديل التفتيش فقط وهو مسودة أو مُعاد.",
    NOT_WAITING_FOR_REVIEW: "هذا التفتيش ليس بانتظار المراجعة.",
    REASON_REQUIRED: "أدخل سببًا لا يقل عن 5 أحرف.",
    WRONG_STAGE: "هذا التفتيش بانتظار مرحلة مراجعة أخرى.",
    SELF_REVIEW: "لا يمكنك مراجعة تفتيش قمت بتنفيذه.",
    ALREADY_REVIEWED: "سبق أن اعتمدت مرحلة سابقة من هذا التفتيش.",
    INVALID_TRANSITION: "تغيير الحالة هذا غير مسموح.",
    NOT_OWNER: "مسؤول الإجراء فقط يمكنه تنفيذ ذلك.",
    NOT_VERIFIER: "المراجع المخوّل فقط يمكنه إغلاق الإجراء أو إعادته.",
    SELF_VERIFY: "لا يمكن لمسؤول الإجراء التحقق من إجرائه.",
    STORAGE_UNREADABLE: "تعذرت قراءة البيانات المحفوظة ولم يتم استبدالها.",
    STORAGE_FAILED: "تعذر حفظ تغييراتك في هذا المتصفح.",
    NO_REAL_CHANGE: "لم يُصحَّح شيء فعليًا. غيّر سؤالًا عليه ملاحظة قبل الإرسال مرة أخرى. الرد وحده لا يكفي.",
    UNKNOWN: "حدث خطأ ما. حاول مرة أخرى.",
  },
}
export function errorMessage(language: Language, error: unknown) {
  const code = typeof error === "object" && error !== null && "code" in error ? String((error as { code: unknown }).code) : "UNKNOWN"
  return errorText[language][code] ?? errorText[language].UNKNOWN
}
