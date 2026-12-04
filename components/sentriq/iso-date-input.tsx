"use client"
import { useEffect, useState } from "react"
import { isoDateError } from "@/lib/sentriq/iso-date-text"
/** Text date input, always YYYY-MM-DD and left to right, so Arabic does not show the browser mm/dd/yyyy hint. Commits only a valid date or empty. */
export function IsoDateInput({
  value,
  onCommit,
  disabled,
  language,
  id,
  ariaLabel,
  ariaRequired,
}: {
  value: string
  onCommit: (v: string) => void
  disabled?: boolean
  language: "en" | "ar"
  id?: string
  ariaLabel?: string
  ariaRequired?: boolean
}) {
  const [text, setText] = useState(value)
  useEffect(() => setText(value), [value])
  const valid = (v: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v); return !!m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toISOString().slice(0, 10) === v }
  const bad = text !== "" && !valid(text)
  return <><input id={id} type="text" dir="ltr" inputMode="numeric" placeholder="YYYY-MM-DD" pattern="\d{4}-\d{2}-\d{2}" aria-label={ariaLabel} aria-required={ariaRequired} aria-invalid={bad} disabled={disabled} value={text} onChange={(e) => { setText(e.target.value); if (e.target.value === "" || valid(e.target.value)) onCommit(e.target.value) }} />{bad && <small role="alert" className="iso-date-error">{isoDateError[language]}</small>}</>
}
