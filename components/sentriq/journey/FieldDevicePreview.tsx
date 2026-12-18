"use client"

import { Camera, FileText, MapPin, Paperclip, PenLine } from "lucide-react"

import type { FormQuestion } from "@/lib/sentriq/journey/api"
import { canonicalFieldType, choicesFor } from "@/lib/sentriq/journey/field-types"

/**
 * The Live Field Device: the question as the field worker's phone would show it.
 *
 * It used to draw a SAFE / UNSAFE pair for every question whatever its type, which is the yes/no
 * control, so a multiple-choice question showed no answers at all and a photo question showed a
 * compliance button. Each type now draws the control it actually is; a type the preview cannot
 * draw yet falls back to its name rather than to a control that would answer something else.
 */
export function FieldDevicePreview({
  question,
  lang,
  t,
}: {
  question: FormQuestion
  lang: "en" | "ar"
  t: (text: string) => string
}) {
  const type = canonicalFieldType(question.fieldType)
  const choices = choicesFor(question.options, question.optionsAr)
  const prompt = lang === "ar" ? question.promptAr || question.promptEn : question.promptEn
  const secondary = lang === "ar" ? question.promptEn : question.promptAr

  return (
    <div className="mx-auto w-[248px] rounded-[24px] border-[4px] border-[#14171D] bg-[#FAF8F4] p-3">
      <div className="mx-auto mb-2.5 h-3 w-16 rounded-full bg-[#14171D]" aria-hidden="true" />
      <p className="border-b border-[#E7E2D7] pb-2 font-mono text-[10.5px] font-medium uppercase text-[#5B564D]">
        SENTRIQ FIELD · {question.code}
      </p>
      <div className="mt-3 space-y-2.5">
        <p dir={lang === "ar" ? "rtl" : "ltr"} className="text-[12.5px] font-semibold text-[#14171D]">
          {prompt}
          {question.required ? <span className="text-[#D9461F]"> *</span> : null}
        </p>
        {secondary ? (
          <p dir={lang === "ar" ? "ltr" : "rtl"} className="text-[11px] text-[#5B564D]">
            {secondary}
          </p>
        ) : null}

        <div data-device-type={type} className="space-y-1.5">
          {type === "yes_no" ? (
            <>
              <div className="flex h-9 items-center justify-center rounded-[5px] bg-[#3D424D] text-[11.5px] font-medium text-white!">
                SAFE / آمن
              </div>
              <div className="flex h-9 items-center justify-center gap-1.5 rounded-[5px] bg-[#D9461F] text-[11.5px] font-semibold text-white!">
                <span>UNSAFE / غير آمن</span>
              </div>
            </>
          ) : null}

          {type === "single_select" || type === "multi_select" ? (
            choices.length === 0 ? (
              <p className="rounded-[5px] border border-dashed border-[#C9C1B0] p-2 text-center text-[10.5px] text-[#6B7280]">
                {t("Add options to see them here")}
              </p>
            ) : (
              choices.map((choice, index) => (
                <div key={index} className="flex items-center gap-2 rounded-[5px] border border-[#DDD7CA] bg-[#FAF8F4] px-2 py-1.5">
                  <span
                    className={`h-3 w-3 shrink-0 border border-[#8A8375] ${type === "single_select" ? "rounded-full" : "rounded-[2px]"}`}
                    aria-hidden="true"
                  />
                  <span dir={lang === "ar" ? "rtl" : "ltr"} className="text-[11px] text-[#14171D]">
                    {(lang === "ar" ? choice.ar : choice.en) || choice.en || choice.ar}
                  </span>
                </div>
              ))
            )
          ) : null}

          {type === "short_text" ? (
            <div className="flex h-9 items-center rounded-[5px] border border-[#C9C1B0] bg-[#FAF8F4] px-2 text-[11px] text-[#8A8375]">
              {t("Short answer")}
            </div>
          ) : null}
          {type === "long_text" ? (
            <div className="flex h-16 items-start rounded-[5px] border border-[#C9C1B0] bg-[#FAF8F4] px-2 py-1.5 text-[11px] text-[#8A8375]">
              {t("Long answer")}
            </div>
          ) : null}
          {type === "integer" || type === "decimal" ? (
            <div className="flex h-9 items-center justify-between rounded-[5px] border border-[#C9C1B0] bg-[#FAF8F4] px-2 font-mono text-[11px] text-[#8A8375]">
              <span>{type === "integer" ? t("Whole number") : t("Measurement")}</span>
              <span>{type === "integer" ? "0" : "0.00"}</span>
            </div>
          ) : null}
          {type === "date" ? (
            <div className="flex h-9 items-center justify-between rounded-[5px] border border-[#C9C1B0] bg-[#FAF8F4] px-2 font-mono text-[11px] text-[#8A8375]">
              <span>{t("Date")}</span>
              <span>YYYY-MM-DD</span>
            </div>
          ) : null}
          {type === "time" ? (
            <div className="flex h-9 items-center justify-between rounded-[5px] border border-[#C9C1B0] bg-[#FAF8F4] px-2 font-mono text-[11px] text-[#8A8375]">
              <span>{t("Time")}</span>
              <span>--:--</span>
            </div>
          ) : null}
          {type === "datetime" ? (
            <div className="flex h-9 items-center justify-between rounded-[5px] border border-[#C9C1B0] bg-[#FAF8F4] px-2 font-mono text-[11px] text-[#8A8375]">
              <span>{t("Date and time")}</span>
              <span>YYYY-MM-DD --:--</span>
            </div>
          ) : null}
          {type === "photo" ? (
            <div className="flex h-16 flex-col items-center justify-center gap-1 rounded-[5px] border border-dashed border-[#C9C1B0] bg-[#F6F3EC] text-[10.5px] font-semibold text-[#5B564D]">
              <Camera className="h-4 w-4" aria-hidden="true" />
              {t("Take photo")}
            </div>
          ) : null}
          {type === "file" ? (
            <div className="flex h-16 flex-col items-center justify-center gap-1 rounded-[5px] border border-dashed border-[#C9C1B0] bg-[#F6F3EC] text-[10.5px] font-semibold text-[#5B564D]">
              <Paperclip className="h-4 w-4" aria-hidden="true" />
              {t("Attach file")}
            </div>
          ) : null}
          {type === "attestation" ? (
            <div className="flex items-start gap-2 rounded-[5px] border border-[#DDD7CA] bg-[#FAF8F4] px-2 py-1.5">
              <span className="mt-0.5 h-3 w-3 shrink-0 rounded-[2px] border border-[#8A8375]" aria-hidden="true" />
              <span className="text-[10.5px] text-[#14171D]">{t("I confirm this information is accurate.")}</span>
            </div>
          ) : null}
          {type === "signature" ? (
            <div className="flex h-16 flex-col items-center justify-end gap-1 rounded-[5px] border border-[#C9C1B0] bg-[#FAF8F4] pb-1.5">
              <PenLine className="h-4 w-4 text-[#8A8375]" aria-hidden="true" />
              <span className="border-t border-[#8A8375] px-6 text-[10px] text-[#6B7280]">{t("Sign here")}</span>
            </div>
          ) : null}
          {type === "gps" ? (
            <div className="flex h-9 items-center justify-center gap-1.5 rounded-[5px] border border-[#C9C1B0] bg-[#FAF8F4] text-[11px] font-semibold text-[#13161B]">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              {t("Capture location")}
            </div>
          ) : null}
          {type === "instruction" ? (
            <div className="flex items-start gap-2 rounded-[5px] border border-[#DDD7CA] bg-[#F1EEE6] px-2 py-1.5">
              <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#5B564D]" aria-hidden="true" />
              <span className="text-[10.5px] text-[#3D424D]">{t("Information for the inspector")}</span>
            </div>
          ) : null}
          {type === "calculated" ? (
            <div className="flex h-9 items-center justify-between rounded-[5px] border border-[#DDD7CA] bg-[#EFECE5] px-2 font-mono text-[11px] text-[#5B564D]">
              <span>{t("Calculated")}</span>
              <span>—</span>
            </div>
          ) : null}
          {!PREVIEWABLE_TYPES.has(type) ? (
            <div className="rounded-[5px] border border-[#DDD7CA] bg-[#FAF8F4] px-2 py-1.5 font-mono text-[10.5px] text-[#6B7280]">
              {question.fieldType}
            </div>
          ) : null}
        </div>

        {question.autoFlagOnUnsafe ? (
          <div className="rounded-[5px] border border-[#F2C3B5] bg-[#FCEAE4]/70 p-2 text-center">
            <Camera className="mx-auto h-3.5 w-3.5 text-[#B53717]" aria-hidden="true" />
            <p className="mt-1 font-mono text-[10px] font-semibold uppercase text-[#B53717]">
              {t("FINDING TRIGGERED · PHOTO EVIDENCE")}
            </p>
          </div>
        ) : null}
      </div>
    </div>
  )
}

/** The types this preview draws. Anything else shows its name, never a control that answers for it. */
const PREVIEWABLE_TYPES = new Set([
  "yes_no",
  "single_select",
  "multi_select",
  "short_text",
  "long_text",
  "integer",
  "decimal",
  "date",
  "time",
  "datetime",
  "photo",
  "file",
  "attestation",
  "signature",
  "instruction",
  "gps",
  "calculated",
])
