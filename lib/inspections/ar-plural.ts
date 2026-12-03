import { localDigits } from "../sentriq/format.ts"
/** Arabic count forms. 1 = singular, 2 = dual, 3 to 10 = plural, 11 and up (and 0) = singular accusative. Arabic is a draft for native review. */
export type ArCategory = "one" | "two" | "few" | "many"
export const arCategory = (n: number): ArCategory => { const x = Math.abs(Math.trunc(n)), r = x % 100; return x === 1 ? "one" : x === 2 ? "two" : r >= 3 && r <= 10 ? "few" : "many" }
/** "يوم واحد", "يومين", "3 أيام", "11 يومًا" style phrase. */
export const arCount = (n: number, forms: Record<ArCategory, string>): string => { const c = arCategory(n); return c === "one" || c === "two" ? forms[c] : forms[c].replace("{n}", localDigits(String(Math.abs(Math.trunc(n))), "ar")) } // digits follow AR_DIGITS
/** Round hundreds take the noun in the singular ("مئة يوم", not "100 يومًا"). Draft for native review. */
const ROUND: Record<number, string> = { 100: "مئة", 200: "مئتا", 300: "ثلاثمئة", 400: "أربعمئة", 500: "خمسمئة", 1000: "ألف" }
export const arDays = (n: number) => ROUND[Math.abs(Math.trunc(n))] ? `${ROUND[Math.abs(Math.trunc(n))]} يوم` : arCount(n, { one: "يوم واحد", two: "يومين", few: "{n} أيام", many: "{n} يومًا" })
export const arMinutes = (n: number) => arCount(n, { one: "دقيقة واحدة", two: "دقيقتين", few: "{n} دقائق", many: "{n} دقيقة" })
export const arSections = (n: number) => arCount(n, { one: "قسم واحد", two: "قسمان", few: "{n} أقسام", many: "{n} قسمًا" })
export const arQuestions = (n: number) => arCount(n, { one: "سؤال واحد", two: "سؤالان", few: "{n} أسئلة", many: "{n} سؤالًا" })
