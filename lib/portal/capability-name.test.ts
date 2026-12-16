import test from "node:test"
import assert from "node:assert/strict"

import { capabilityName, indexCatalogue, indexModules, moduleName } from "./capability-name.ts"

const entry = (permissionKey: string, labelEn: string | null, labelAr: string | null, moduleLabelEn: string | null = "HSE", moduleLabelAr: string | null = "السلامة والصحة المهنية") => ({
  permissionKey,
  moduleKey: "hse",
  featureKey: null,
  labelEn,
  labelAr,
  moduleLabelEn,
  moduleLabelAr,
})

test("the Arabic name is shown on an Arabic screen and the English one on an English screen", () => {
  const e = entry("hse.contractors.manage", "Manage contractor companies", "إدارة شركات المقاولين")
  assert.deepEqual(capabilityName(e, "hse.contractors.manage", "ar"), { text: "إدارة شركات المقاولين", fromCatalogue: true })
  assert.deepEqual(capabilityName(e, "hse.contractors.manage", "en"), { text: "Manage contractor companies", fromCatalogue: true })
})

test("the three keys that used to read as capitalised English now read as their catalogue names", () => {
  const catalogue = indexCatalogue([
    entry("hse.contractors", "Contractor companies", "إدارة شركات المقاولين"),
    entry("hse.engagements", "Individual engagements", "إدارة ارتباطات الأفراد"),
    entry("hse.actions.close_review.critical", "Verify critical closure", "اعتماد إغلاق الإجراءات الحرجة"),
  ])
  assert.equal(capabilityName(catalogue.get("hse.contractors"), "hse.contractors", "ar").text, "إدارة شركات المقاولين")
  assert.equal(capabilityName(catalogue.get("hse.engagements"), "hse.engagements", "ar").text, "إدارة ارتباطات الأفراد")
  assert.equal(capabilityName(catalogue.get("hse.actions.close_review.critical"), "hse.actions.close_review.critical", "ar").text, "اعتماد إغلاق الإجراءات الحرجة")
})

test("a missing name is the key, never a capitalised key pretending to be a name", () => {
  const key = "hse.actions.close_review.critical"
  assert.deepEqual(capabilityName(undefined, key, "ar"), { text: key, fromCatalogue: false })
  assert.deepEqual(capabilityName(entry(key, null, null), key, "ar"), { text: key, fromCatalogue: false })
  assert.deepEqual(capabilityName(entry(key, "  ", null), key, "en"), { text: key, fromCatalogue: false })
})

test("a name in the other language is better than a key, and still counts as a name", () => {
  const key = "hse.forms.read"
  assert.equal(capabilityName(entry(key, "View forms", null), key, "ar").text, "View forms")
  assert.equal(capabilityName(entry(key, null, "عرض النماذج"), key, "en").text, "عرض النماذج")
})

test("an unreadable catalogue degrades to keys, not to a crash", () => {
  const empty = indexCatalogue(null)
  assert.equal(empty.size, 0)
  assert.equal(capabilityName(empty.get("anything"), "anything", "ar").text, "anything")
})

test("module headings come from the catalogue row, in the page's language", () => {
  const rows = [
    { ...entry("hse.forms.read", "View forms", "عرض النماذج"), moduleKey: "hse" },
    { ...entry("iam.members.lifecycle", "Manage members", "إدارة الأعضاء"), moduleKey: "iam", moduleLabelEn: "Identity and access", moduleLabelAr: "الهوية والصلاحيات" },
  ]
  const modules = indexModules(rows)
  assert.deepEqual(moduleName(modules.get("hse"), "hse", "ar"), { text: "السلامة والصحة المهنية", fromCatalogue: true })
  assert.deepEqual(moduleName(modules.get("iam"), "iam", "en"), { text: "Identity and access", fromCatalogue: true })
})

test("a module with no name is its key, and a missing module row is the key too", () => {
  const rows = [{ ...entry("hse.forms.read", "View forms", "عرض النماذج"), moduleLabelEn: null, moduleLabelAr: null }]
  const modules = indexModules(rows)
  assert.deepEqual(moduleName(modules.get("hse"), "hse", "ar"), { text: "hse", fromCatalogue: false })
  assert.deepEqual(moduleName(undefined, "risk", "ar"), { text: "risk", fromCatalogue: false })
})
