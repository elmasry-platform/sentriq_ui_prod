import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { createQuestion, emptyForm } from "../forms/domain.ts"
import type { ApiResult, InspectionDetail, InspectionReview, SyncResponse } from "./backend-inspections.ts"
import {
  answersArrayToMap,
  buildAnswersOp,
  buildStartOp,
  buildSubmitOps,
  canEditInspection,
  canReviewInspection,
  extractTemplateFromServer,
  formatAnswerError,
  inspectSyncResult,
  isSelfInspection,
  latestReturnedContext,
  mapToAnswersArray,
  missingRequiredQuestionIds,
  verifyInspectionAfterUnknown,
} from "./backend-inspections.ts"

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const ISO_Z_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/

test("isSelfInspection, canEditInspection, and canReviewInspection handle userId, null inspectorId + membershipId, and block self-review", () => {
  const draftSelfByUser = { status: "draft" as const, inspectorId: "u1", inspectorMembershipId: "m1" }
  const returnedNullUser = { status: "returned" as const, inspectorId: null, inspectorMembershipId: "m1" }
  const submittedNullUser = { status: "submitted" as const, inspectorId: null, inspectorMembershipId: "m1" }
  const inReviewOther = { status: "in_review" as const, inspectorId: "u2", inspectorMembershipId: "m2" }
  const approvedOther = { status: "approved" as const, inspectorId: "u2", inspectorMembershipId: "m2" }

  assert.equal(isSelfInspection(draftSelfByUser, "u1", "other-m"), true)
  assert.equal(isSelfInspection(returnedNullUser, "u1", "m1"), true)
  assert.equal(isSelfInspection(returnedNullUser, "u1", "other-m"), false)
  assert.equal(isSelfInspection(returnedNullUser, null, null), false)

  assert.equal(canEditInspection(draftSelfByUser, "u1", "other-m"), true)
  assert.equal(canEditInspection(returnedNullUser, "u-any", "m1"), true)
  assert.equal(canEditInspection(returnedNullUser, "u-any", "m-other"), false)
  assert.equal(canEditInspection(submittedNullUser, "u-any", "m1"), false)

  // Self-review must be blocked even when inspectorId is null and only inspectorMembershipId matches.
  assert.equal(canReviewInspection(submittedNullUser, "u-any", "m1"), false)
  assert.equal(canReviewInspection(submittedNullUser, "u-reviewer", "m-reviewer"), true)
  assert.equal(canReviewInspection(inReviewOther, "u1", "m1"), true)
  assert.equal(canReviewInspection(approvedOther, "u1", "m1"), false)
  assert.equal(canReviewInspection(draftSelfByUser, "u-reviewer", "m-reviewer"), false)
})

test("answersArrayToMap and mapToAnswersArray convert answers and filter hidden answers via visibleIds", () => {
  assert.deepEqual(answersArrayToMap(undefined), {})
  const mapped = answersArrayToMap([
    { questionId: "q1", value: "ok" },
    { questionId: "q2", value: 0 },
    { questionId: "q3", value: false },
    { questionId: "", value: "ignored" },
  ])
  assert.deepEqual(mapped, { q1: "ok", q2: 0, q3: false })

  const all = mapToAnswersArray({ q1: "ok", q2: 0, q3: false, q4: undefined, q5: "hidden" })
  assert.deepEqual(all, [
    { questionId: "q1", value: "ok" },
    { questionId: "q2", value: 0 },
    { questionId: "q3", value: false },
    { questionId: "q5", value: "hidden" },
  ])

  const visibleOnly = mapToAnswersArray(
    { q1: "ok", q2: 0, q5: "hidden" },
    new Set(["q1", "q2"]),
  )
  assert.deepEqual(visibleOnly, [
    { questionId: "q1", value: "ok" },
    { questionId: "q2", value: 0 },
  ])
})

test("buildStartOp, buildAnswersOp, and buildSubmitOps produce valid UUIDs, ISO timestamps, revision chaining, and 300-char title clamp", () => {
  const longTitle = "  " + "A".repeat(350) + "  "
  const started = buildStartOp({ tenantId: "ten-1", templateId: "tpl-1", siteId: "site-1", title: longTitle })
  assert.match(started.inspectionId, UUID_RE)
  assert.match(started.op.clientOpId, UUID_RE)
  assert.equal(started.op.inspectionId, started.inspectionId)
  assert.match(started.op.deviceNowAtSend ?? "", ISO_Z_RE)
  assert.equal(started.op.op, "start")
  assert.equal(started.op.title?.length, 300)

  const blankTitle = buildStartOp({ tenantId: "ten-1", templateId: "tpl-1", siteId: "site-1", title: "   " })
  assert.equal("title" in blankTitle.op, false)

  const ansOp = buildAnswersOp({
    tenantId: "ten-1",
    inspectionId: started.inspectionId,
    expectedRevision: 1,
    answers: [{ questionId: "q1", value: "yes" }],
  })
  assert.equal(ansOp.op, "answers")
  assert.match(ansOp.clientOpId, UUID_RE)
  assert.match(ansOp.deviceNowAtSend ?? "", ISO_Z_RE)
  assert.equal(ansOp.expectedRevision, 1)

  const [subAns, subOp] = buildSubmitOps({
    tenantId: "ten-1",
    inspectionId: started.inspectionId,
    expectedRevision: 4,
    answers: [{ questionId: "q1", value: "yes" }],
    confirmHiddenQuestionIds: ["q_hidden"],
  })
  assert.equal(subAns.expectedRevision, 4)
  assert.equal(subOp.expectedRevision, 5)
  assert.notEqual(subAns.clientOpId, subOp.clientOpId)
  assert.match(subOp.clientOpId, UUID_RE)
  assert.match(subOp.deviceNowAtSend ?? "", ISO_Z_RE)
  assert.deepEqual(subOp.confirmHiddenQuestionIds, ["q_hidden"])

  const [, subNoHidden] = buildSubmitOps({
    tenantId: "ten-1",
    inspectionId: started.inspectionId,
    expectedRevision: 2,
    answers: [],
    confirmHiddenQuestionIds: [],
  })
  assert.equal("confirmHiddenQuestionIds" in subNoHidden, false)
})

test("inspectSyncResult returns first rejected reason (ignoring downstream previous_op_rejected), handles applied/duplicate and malformed results", () => {
  assert.deepEqual(inspectSyncResult(undefined as unknown as SyncResponse), {
    ok: false,
    reason: "server_no_result",
    errors: [],
  })
  assert.deepEqual(inspectSyncResult({ results: [] }), {
    ok: false,
    reason: "server_no_result",
    errors: [],
  })

  const rejected = inspectSyncResult({
    results: [
      { clientOpId: "1", status: "applied", inspectionId: "i1", revision: 1 },
      {
        clientOpId: "2",
        status: "rejected",
        reason: "validation_failed",
        errors: [{ code: "required", question_id: "q1", detail: "missing" }],
      },
      { clientOpId: "3", status: "rejected", reason: "previous_op_rejected" },
    ],
  })
  assert.deepEqual(rejected, {
    ok: false,
    reason: "validation_failed",
    errors: [{ code: "required", question_id: "q1", detail: "missing" }],
  })

  const emptyReason = inspectSyncResult({
    results: [{ clientOpId: "1", status: "rejected", reason: "" }],
  })
  assert.deepEqual(emptyReason, { ok: false, reason: "database_error", errors: [] })

  const applied = inspectSyncResult({
    results: [
      { clientOpId: "1", status: "duplicate", inspectionId: "i1", revision: 1 },
      { clientOpId: "2", status: "applied", inspectionId: "i1", revision: 2 },
    ],
  })
  assert.deepEqual(applied, { ok: true, inspectionId: "i1", revision: 2 })
})

test("extractTemplateFromServer handles wrapped, direct, and invalid template payloads", () => {
  for (const bad of [null, undefined, "x", 5, [], {}]) {
    assert.equal(extractTemplateFromServer(bad), null)
  }

  const wrapped = extractTemplateFromServer({
    formId: "tpl-1",
    title: { en: "Safety Walk", ar: 123 },
    category: "HSE",
    version: 4,
    definition: {
      sections: [{ id: "", title: { en: "Sec 1" }, questionIds: ["q1"] }],
      questions: [{ id: "q1", sectionId: "s0", type: "short_text", title: { en: "Name" } }],
    },
  })
  assert.ok(wrapped)
  assert.equal(wrapped.id, "tpl-1")
  assert.equal(wrapped.revision, 4)
  assert.deepEqual(wrapped.title, { en: "Safety Walk", ar: "" })
  assert.equal(wrapped.category, "HSE")
  assert.ok(typeof wrapped.sections[0].id === "string" && wrapped.sections[0].id.length > 0, "a section stored without an id gets one")
  assert.deepEqual(wrapped.questions[0].help, { en: "", ar: "" })
  assert.deepEqual(wrapped.questions[0].conditions, [])
  assert.equal(wrapped.questions[0].scoring.included, true)

  const direct = extractTemplateFromServer({
    id: "tpl-direct",
    title: { ar: "نموذج" },
    sections: [{ id: "s1", title: { en: "S1", ar: "" }, description: { en: "", ar: "" }, questionIds: [] }],
    questions: [],
  })
  assert.ok(direct)
  assert.equal(direct.id, "tpl-direct")
  assert.equal(direct.category, "Custom")
  assert.equal(direct.revision, 0)
})

test("extractTemplateFromServer unwraps snapshot envelopes from GET /v1/forms/:id/versions/:version and normalizes missing scoring", () => {
  const snapshotWithDef = extractTemplateFromServer({
    formId: "tpl-ver-1",
    version: 3,
    title: { en: "Top Title Fallback" },
    snapshot: {
      title: { en: "Versioned Safety Form", ar: "نموذج السلامة" },
      category: "Fire Safety",
      definition: {
        sections: [{ id: "sec-1", title: { en: "General", ar: "" }, description: { en: "", ar: "" }, questionIds: ["q1", "q2"] }],
        questions: [
          { id: "q1", sectionId: "sec-1", type: "boolean", title: { en: "Exits clear?" } },
          { id: "q2", sectionId: "sec-1", type: "instruction", title: { en: "Read carefully" } },
        ],
      },
    },
  })
  assert.ok(snapshotWithDef)
  assert.equal(snapshotWithDef.id, "tpl-ver-1")
  assert.equal(snapshotWithDef.revision, 3)
  assert.deepEqual(snapshotWithDef.title, { en: "Versioned Safety Form", ar: "نموذج السلامة" })
  assert.equal(snapshotWithDef.category, "Fire Safety")
  assert.deepEqual(snapshotWithDef.questions[0].scoring, {
    weight: 1,
    included: true,
    naAllowed: false,
    unknownAllowed: false,
    denominator: "answered",
  })
  assert.deepEqual(snapshotWithDef.questions[1].scoring, {
    weight: 1,
    included: false,
    naAllowed: false,
    unknownAllowed: false,
    denominator: "answered",
  })

  const snapshotDirect = extractTemplateFromServer({
    version: 2,
    title: { en: "Top Level Title", ar: "عنوان رئيسي" },
    snapshot: {
      id: "tpl-ver-2",
      title: { en: "  ", ar: "" },
      sections: [{ id: "s1", title: { en: "Main", ar: "" }, description: { en: "", ar: "" }, questionIds: ["q1", "q2"] }],
      questions: [
        { id: "q1", sectionId: "s1", type: "short_text", title: { en: "Notes" } },
        {
          id: "q2",
          sectionId: "s1",
          type: "integer",
          title: { en: "Count" },
          scoring: { weight: 5, passValue: 1, denominator: "all" },
        },
      ],
    },
  })
  assert.ok(snapshotDirect)
  assert.equal(snapshotDirect.id, "tpl-ver-2")
  assert.equal(snapshotDirect.revision, 2)
  assert.deepEqual(snapshotDirect.title, { en: "Top Level Title", ar: "عنوان رئيسي" })
  assert.equal(snapshotDirect.category, "Custom")
  assert.deepEqual(snapshotDirect.questions[0].scoring, {
    weight: 1,
    included: true,
    naAllowed: false,
    unknownAllowed: false,
    denominator: "answered",
  })
  assert.deepEqual(snapshotDirect.questions[1].scoring, {
    weight: 5,
    included: true,
    passValue: 1,
    naAllowed: false,
    unknownAllowed: false,
    denominator: "all",
  })
})

test("latestReturnedContext returns the most recent returned review or null", () => {
  assert.equal(latestReturnedContext(undefined as unknown as InspectionReview[]), null)
  assert.equal(latestReturnedContext([]), null)
  assert.equal(
    latestReturnedContext([
      { id: "r1", workspaceId: "w", inspectionId: "i", stage: "reviewer_1", decision: "approved", actorId: "u", reason: null, revision: 2, at: "2026-01-01T00:00:00Z" },
    ]),
    null,
  )

  const ctx = latestReturnedContext([
    { id: "r1", workspaceId: "w", inspectionId: "i", stage: "reviewer_1", decision: "returned", actorId: "u", reason: "Old reason", revision: 2, at: "2026-01-01T00:00:00Z", flaggedQuestionIds: ["q1"] },
    { id: "r2", workspaceId: "w", inspectionId: "i", stage: "reviewer_1", decision: "approved", actorId: "u", reason: null, revision: 3, at: "2026-01-02T00:00:00Z" },
    { id: "r3", workspaceId: "w", inspectionId: "i", stage: "reviewer_2", decision: "returned", actorId: "u2", reason: undefined as unknown as null, revision: 4, at: "2026-01-03T00:00:00Z" },
  ])
  assert.deepEqual(ctx, {
    reason: null,
    flaggedQuestionIds: [],
    stage: "reviewer_2",
    at: "2026-01-03T00:00:00Z",
  })
})

test("missingRequiredQuestionIds respects conditional visibility, dynamic require rules, instruction skip, required photo/file evidence, and maxFiles", () => {
  const form = emptyForm()
  const secId = form.sections[0].id
  const qTrigger = createQuestion("boolean", secId); qTrigger.required = true
  const qHiddenReq = createQuestion("short_text", secId); qHiddenReq.required = true
  const qDynReq = createQuestion("short_text", secId); qDynReq.required = false
  const qPhoto = createQuestion("photo", secId); qPhoto.required = true; qPhoto.config.maxFiles = 2
  const qFile = createQuestion("file", secId); qFile.required = true; qFile.config.maxFiles = 1
  const qInstr = createQuestion("instruction", secId)

  qHiddenReq.conditions.push({
    id: "c1",
    sourceQuestionId: qTrigger.id,
    operator: "equals",
    value: true,
    targetQuestionId: qHiddenReq.id,
    effect: "show",
  })
  qDynReq.conditions.push({
    id: "c2",
    sourceQuestionId: qTrigger.id,
    operator: "equals",
    value: false,
    targetQuestionId: qDynReq.id,
    effect: "require",
  })

  form.questions = [qTrigger, qHiddenReq, qDynReq, qPhoto, qFile, qInstr]
  form.sections[0].questionIds = form.questions.map((q) => q.id)

  // When trigger is false: qHiddenReq is hidden (not missing), qDynReq is dynamically required (missing),
  // and the required photo/file questions with no evidence are missing too.
  assert.deepEqual(
    missingRequiredQuestionIds(form, { [qTrigger.id]: false, [qPhoto.id]: [] }),
    [qDynReq.id, qPhoto.id, qFile.id],
  )
  assert.deepEqual(
    missingRequiredQuestionIds(form, { [qTrigger.id]: false, [qDynReq.id]: "ok", [qPhoto.id]: "", [qFile.id]: [] }),
    [qPhoto.id, qFile.id],
  )

  // When trigger is true: qHiddenReq is shown & required (missing), qDynReq is optional,
  // valid photo/file string refs within maxFiles pass, and overflowing maxFiles is flagged.
  assert.deepEqual(
    missingRequiredQuestionIds(form, { [qTrigger.id]: true, [qPhoto.id]: ["ev-1"], [qFile.id]: ["doc-1"] }),
    [qHiddenReq.id],
  )
  assert.deepEqual(
    missingRequiredQuestionIds(form, {
      [qTrigger.id]: true,
      [qHiddenReq.id]: "visible answer",
      [qPhoto.id]: ["ev-1", "ev-2", "ev-3"],
      [qFile.id]: ["doc-1", "doc-2"],
    }),
    [qPhoto.id, qFile.id],
  )
})

test("required photo/file evidence blocks submission when empty and passes with evidence ids (P1)", () => {
  const form = emptyForm()
  const secId = form.sections[0].id
  const qPhoto = createQuestion("photo", secId); qPhoto.required = true; qPhoto.config.maxFiles = 3
  const qFile = createQuestion("file", secId); qFile.required = true; qFile.config.maxFiles = 1
  const qOptional = createQuestion("photo", secId); qOptional.required = false
  const qTrigger = createQuestion("boolean", secId); qTrigger.required = true
  const qConditional = createQuestion("photo", secId); qConditional.required = true
  qConditional.conditions.push({
    id: "c-photo",
    sourceQuestionId: qTrigger.id,
    operator: "equals",
    value: true,
    targetQuestionId: qConditional.id,
    effect: "show",
  })
  form.questions = [qTrigger, qPhoto, qFile, qOptional, qConditional]
  form.sections[0].questionIds = form.questions.map((q) => q.id)

  // Failure mode A: a required photo/file question with no evidence used to pass submission.
  for (const empty of [undefined, null, "", []]) {
    assert.deepEqual(
      missingRequiredQuestionIds(form, { [qTrigger.id]: true, [qPhoto.id]: empty, [qFile.id]: empty, [qConditional.id]: ["ev-c"] }),
      [qPhoto.id, qFile.id],
    )
  }
  assert.deepEqual(
    missingRequiredQuestionIds(form, { [qTrigger.id]: true, [qPhoto.id]: ["ev-1"], [qFile.id]: ["doc-1"], [qConditional.id]: ["ev-c"] }),
    [],
  )

  // Failure mode B guard: evidence ids are the accepted answer shape and are not blocked.
  assert.deepEqual(
    missingRequiredQuestionIds(form, { [qTrigger.id]: true, [qPhoto.id]: ["ev-1", "ev-2"], [qFile.id]: ["doc-1"], [qConditional.id]: ["ev-c"] }),
    [],
  )

  // An optional empty photo question never blocks, and a hidden conditional photo is not missing.
  assert.deepEqual(
    missingRequiredQuestionIds(form, { [qTrigger.id]: false, [qPhoto.id]: ["ev-1"], [qFile.id]: ["doc-1"], [qOptional.id]: [] }),
    [],
  )

  // Limits and shapes still apply on top of the required check.
  assert.deepEqual(
    missingRequiredQuestionIds(form, { [qTrigger.id]: true, [qPhoto.id]: ["ev-1", "ev-2", "ev-3", "ev-4"], [qFile.id]: ["doc-1"], [qConditional.id]: ["ev-c"] }),
    [qPhoto.id],
  )
  assert.deepEqual(
    missingRequiredQuestionIds(form, { [qTrigger.id]: true, [qPhoto.id]: [{ name: "a.jpg" }], [qFile.id]: ["doc-1"], [qConditional.id]: ["ev-c"] }),
    [qPhoto.id],
  )
})

test("the runner's submit path gates every submit branch on missingRequiredQuestionIds", () => {
  const src = readFileSync(new URL("../../components/portal/inspections-real.tsx", import.meta.url), "utf8")
  const start = src.indexOf("async function submitInspection()")
  assert.ok(start > 0, "submitInspection not found")
  const rest = src.slice(start)
  const nextFn = rest.slice(1).search(/\n  (async )?function /)
  const body = nextFn > 0 ? rest.slice(0, nextFn + 1) : rest

  const guardAt = body.indexOf("missingRequiredQuestionIds(formDef, answers)")
  assert.ok(guardAt > 0, "submitInspection does not call missingRequiredQuestionIds")

  // The guard must block: it sets the required-missing message, scrolls to the first missing
  // question, and returns before any network op.
  const guardBlock = body.slice(guardAt, guardAt + 700)
  assert.match(guardBlock, /missingIds\.length > 0/)
  assert.match(guardBlock, /requiredMissing/)
  assert.match(guardBlock, /return/)

  for (const call of ["client.sync(", "client.resubmitInspection("]) {
    const callAt = body.indexOf(call)
    assert.ok(callAt > 0, `${call} not found in submitInspection`)
    assert.ok(guardAt < callAt, `${call} runs before the required-question guard`)
  }

  // The guard runs before the submit ops are built for either branch (draft submit and resubmit).
  const opsAt = body.indexOf("buildSubmitOps(")
  if (opsAt > 0) assert.ok(guardAt < opsAt, "buildSubmitOps runs before the required-question guard")
})

test("formatAnswerError validates photo/file placeholders, string-ref maxFiles overflow, repeat_group, and Arabic-Indic digits in EN and AR", () => {
  const qPhoto = createQuestion("photo", "s1")
  qPhoto.required = true
  qPhoto.config.maxFiles = 2
  const qFile = createQuestion("file", "s1")
  qFile.required = true
  qFile.config.maxFiles = 3

  // A required photo/file question with no evidence reports the required error, so the runner
  // shows it on the question and submission is blocked; the same value on an optional one stays silent.
  for (const empty of [undefined, null, "", []]) {
    assert.equal(formatAnswerError(qPhoto, empty, "en"), "This field is required.")
    assert.equal(formatAnswerError(qPhoto, empty, "ar"), "هذا الحقل مطلوب.")
    assert.equal(formatAnswerError(qFile, empty, "en"), "This field is required.")
    assert.equal(formatAnswerError(qFile, empty, "ar"), "هذا الحقل مطلوب.")
  }
  const qOptionalPhoto = createQuestion("photo", "s1")
  qOptionalPhoto.required = false
  for (const empty of [undefined, null, "", []]) {
    assert.equal(formatAnswerError(qOptionalPhoto, empty, "en"), undefined)
    assert.equal(formatAnswerError(qOptionalPhoto, empty, "ar"), undefined)
  }

  // Valid string-ref arrays within maxFiles pass.
  assert.equal(formatAnswerError(qPhoto, ["ev-1", "ev-2"], "en"), undefined)
  assert.equal(formatAnswerError(qPhoto, ["ev-1", "ev-2"], "ar"), undefined)

  // String-ref overflow triggers maxFiles error with Arabic-Indic digits in AR.
  assert.equal(formatAnswerError(qPhoto, ["ev-1", "ev-2", "ev-3"], "en"), "Choose no more than 2 files.")
  assert.equal(formatAnswerError(qPhoto, ["ev-1", "ev-2", "ev-3"], "ar"), "لا تختر أكثر من ٢ ملفات.")

  // Non-string-array or non-array values on photo/file fail with localized message.
  assert.equal(formatAnswerError(qFile, "not-an-array", "en"), "Choose one or more files.")
  assert.equal(formatAnswerError(qFile, [{ name: "a.pdf" }], "ar"), "اختر ملفًا واحدًا أو أكثر.")

  // Repeat group validation in EN and AR with Arabic-Indic row indices.
  const qRepeat = createQuestion("repeat_group", "s1")
  qRepeat.config = {
    minRows: 2,
    maxRows: 3,
    children: [
      { id: "c_item", type: "short_text", label: { en: "Item", ar: "العنصر" }, required: true, config: {} },
      { id: "c_count", type: "integer", label: { en: "Count", ar: "العدد" }, required: false, config: {} },
    ],
  }
  assert.equal(formatAnswerError(qRepeat, "bad", "en"), "Enter repeating rows.")
  assert.equal(formatAnswerError(qRepeat, "bad", "ar"), "أدخل صفوفًا متكررة.")
  assert.equal(formatAnswerError(qRepeat, [{ c_item: "Helmet", c_count: 1 }], "en"), "Row count is outside the configured range.")
  assert.equal(formatAnswerError(qRepeat, [{ c_item: "Helmet", c_count: 1 }], "ar"), "عدد الصفوف خارج النطاق المحدد.")
  qRepeat.config.minRows = 1
  assert.equal(formatAnswerError(qRepeat, [{ c_item: "", c_count: 1 }], "en"), "Row 1: Item is required.")
  assert.equal(formatAnswerError(qRepeat, [{ c_item: "", c_count: 1 }], "ar"), "الصف ١: العنصر مطلوب.")
  assert.equal(
    formatAnswerError(qRepeat, [{ c_item: "Helmet", c_count: 1 }, { c_item: "Gloves", c_count: 1.5 }], "en"),
    "Row 2: enter a whole number for Count.",
  )
  assert.equal(
    formatAnswerError(qRepeat, [{ c_item: "Helmet", c_count: 1 }, { c_item: "Gloves", c_count: 1.5 }], "ar"),
    "الصف ٢: أدخل عددًا صحيحًا لحقل العدد.",
  )

  // Arabic-Indic digit localization via localDigits for standard field errors (e.g., short_text minLength, time 24h).
  const qText = createQuestion("short_text", "s1")
  qText.config = { minLength: 12, maxLength: 50 }
  assert.equal(formatAnswerError(qText, "abc", "en"), "Minimum length is 12.")
  assert.equal(formatAnswerError(qText, "abc", "ar"), "الحد الأدنى للطول هو ١٢.")

  const qTime = createQuestion("time", "s1")
  assert.equal(formatAnswerError(qTime, "99:99", "en"), "Enter a valid time in 24-hour format.")
  assert.equal(formatAnswerError(qTime, "99:99", "ar"), "أدخل وقتًا صالحًا بصيغة ٢٤ ساعة.")
})

test("verifyInspectionAfterUnknown resolves applied, not_applied, and unknown for revisionBefore === 0 and existing revisions", async () => {
  const detail = (revision: number, status: InspectionDetail["status"] = "draft"): ApiResult<InspectionDetail> => ({
    ok: true,
    status: 200,
    data: {
      id: "i1",
      workspaceId: "w1",
      siteId: "s1",
      templateId: "t1",
      templateVersion: 1,
      title: "Test",
      inspectorId: "u1",
      inspectorMembershipId: "m1",
      status,
      currentStage: null,
      revision,
      createdAt: "2026-01-01T00:00:00Z",
      submittedAt: null,
      updatedAt: "2026-01-01T00:00:00Z",
      answers: [],
    },
  })

  // Start (revisionBefore === 0)
  assert.equal(
    await verifyInspectionAfterUnknown(async () => detail(1), "i1", 0, (r) => (r.revision ?? 0) >= 1),
    "applied",
  )
  assert.equal(
    await verifyInspectionAfterUnknown(
      async () => ({ ok: false, kind: "rejected", status: 404, code: "NOT_FOUND", retryAfterMs: 0 }),
      "i1",
      0,
      () => true,
    ),
    "not_applied",
  )
  assert.equal(
    await verifyInspectionAfterUnknown(async () => detail(0), "i1", 0, (r) => (r.revision ?? 0) >= 1),
    "unknown",
  )
  assert.equal(
    await verifyInspectionAfterUnknown(
      async () => ({ ok: false, kind: "timeout", status: 0, code: "timeout", retryAfterMs: 0 }),
      "i1",
      0,
      () => true,
    ),
    "unknown",
  )

  // Existing revision (revisionBefore > 0)
  assert.equal(
    await verifyInspectionAfterUnknown(async () => detail(3, "submitted"), "i1", 2, (r) => r.status === "submitted"),
    "applied",
  )
  assert.equal(
    await verifyInspectionAfterUnknown(async () => detail(2, "draft"), "i1", 2, (r) => r.status === "submitted"),
    "not_applied",
  )
  assert.equal(
    await verifyInspectionAfterUnknown(async () => detail(4, "draft"), "i1", 2, (r) => r.status === "submitted"),
    "unknown",
  )
  assert.equal(
    await verifyInspectionAfterUnknown(
      async () => ({ ok: false, kind: "server", status: 502, code: "database_error", retryAfterMs: 0 }),
      "i1",
      2,
      () => true,
    ),
    "unknown",
  )
})
