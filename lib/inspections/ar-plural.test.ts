import test from "node:test"
import assert from "node:assert/strict"
import { localDigits } from "../sentriq/format.ts"
const D = (list: string[]) => list.map((x) => localDigits(x, "ar"))
import { arCategory, arDays, arMinutes, arSections, arQuestions } from "./ar-plural.ts"
test("Arabic count categories", () => { assert.deepEqual([0, 1, 2, 3, 10, 11, 99, 100, 102, 103, 111].map(arCategory), ["many", "one", "two", "few", "few", "many", "many", "many", "many", "few", "many"]) })
test("days and minutes phrases", () => { assert.deepEqual([1, 2, 5, 14].map(arDays), D(["يوم واحد", "يومين", "5 أيام", "14 يومًا"])); assert.deepEqual([1, 2, 7, 20].map(arMinutes), D(["دقيقة واحدة", "دقيقتين", "7 دقائق", "20 دقيقة"])) })
test("sections and questions phrases", () => { assert.deepEqual([1, 2, 4, 12].map(arSections), D(["قسم واحد", "قسمان", "4 أقسام", "12 قسمًا"])); assert.deepEqual([1, 2, 7, 30].map(arQuestions), D(["سؤال واحد", "سؤالان", "7 أسئلة", "30 سؤالًا"])) })

test("round hundreds use the singular noun; dual is the oblique form", () => { assert.deepEqual([100, 200, 300, 1000, 101, 150].map(arDays), D(["مئة يوم", "مئتا يوم", "ثلاثمئة يوم", "ألف يوم", "101 يومًا", "150 يومًا"])) })
