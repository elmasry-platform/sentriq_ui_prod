import assert from "node:assert/strict"
import test from "node:test"
import { friendlyError } from "./errors.ts"

test("known codes map to readable copy", () => {
  assert.match(friendlyError("request_failed_401"), /session has expired/i)
  assert.match(friendlyError("membership_not_found"), /no longer exists/i)
})
test("unknown not_authorized codes read as a withdrawn power", () => {
  assert.match(friendlyError("some_new_thing_not_authorized"), /withdrawn/i)
})
test("raw snake_case never reaches a person", () => {
  assert.equal(friendlyError("weird_internal_code"), "Something went wrong. Try again.")
  assert.equal(friendlyError("weird_internal_code", "Custom"), "Custom")
})
test("empty and non-error input use the fallback; plain sentences pass through", () => {
  assert.equal(friendlyError(undefined), "Something went wrong. Try again.")
  assert.equal(friendlyError(new Error("Name is too short.")), "Name is too short.")
})

test("F99.42: the shell error screen maps codes to friendly text, not raw codes", async () => {
  const { readFileSync } = await import("node:fs")
  const src = readFileSync(new URL("../../components/platform/shell.tsx", import.meta.url), "utf8")
  assert.match(src, /title=\{friendlyErrorLang\(lang, error\)\}/)
  const i18n = readFileSync(new URL("./i18n.tsx", import.meta.url), "utf8")
  for (const c of ["request_offline", "request_timeout", "identity_resolution_failed"]) assert.match(i18n, new RegExp(c + ': "err\\.'))
})

test("friendlyErrorLang maps auth codes and ApiError 401/403/404/429 fallbacks to localized EN and AR copy", async () => {
  const { registerHooks } = await import("node:module")
  const { existsSync, readFileSync } = await import("node:fs")
  const { dirname, resolve } = await import("node:path")
  const { fileURLToPath, pathToFileURL } = await import("node:url")
  const ts = (await import("typescript")).default
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..")

  const hook = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (context.parentURL?.startsWith("file:") && !context.parentURL.includes("/node_modules/")) {
        if (specifier.startsWith("@/")) {
          const target = resolve(root, specifier.slice(2))
          for (const ext of ["", ".ts", ".tsx", ".mjs", ".js"]) {
            if (existsSync(target + ext)) return nextResolve(pathToFileURL(target + ext).href, context)
          }
        }
        if (specifier.startsWith("./") || specifier.startsWith("../")) {
          const base = dirname(fileURLToPath(context.parentURL))
          const target = resolve(base, specifier)
          if (!existsSync(target)) {
            for (const ext of [".ts", ".tsx", ".mjs", ".js"]) {
              if (existsSync(target + ext)) return nextResolve(pathToFileURL(target + ext).href, context)
            }
          }
        }
      }
      return nextResolve(specifier, context)
    },
    load(url, context, nextLoad) {
      if (url.endsWith(".tsx") && !url.includes("/node_modules/")) {
        const source = readFileSync(fileURLToPath(url), "utf8")
        const out = ts.transpileModule(source, {
          compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
        })
        return { format: "module", source: out.outputText, shortCircuit: true }
      }
      return nextLoad(url, context)
    },
  })

  try {
    const [{ friendlyErrorLang }, { ApiError }, { COPY }] = await Promise.all([
      import("./i18n.tsx"),
      import("./api.ts"),
      import("./copy.ts"),
    ])

    for (const lang of ["en", "ar"] as const) {
      for (const code of ["invalid_or_expired_token", "http_401", "session_expired"]) {
        assert.equal(friendlyErrorLang(lang, code), COPY[lang]["err.session"], `${lang}:${code}`)
        assert.equal(friendlyErrorLang(lang, new Error(code)), COPY[lang]["err.session"], `${lang}:Error(${code})`)
      }
      assert.equal(friendlyErrorLang(lang, new ApiError(401, "unmapped_code")), COPY[lang]["err.session"], `${lang}:401`)
      assert.equal(friendlyErrorLang(lang, new ApiError(403, "unmapped_code")), COPY[lang]["err.denied"], `${lang}:403`)
      assert.equal(friendlyErrorLang(lang, new ApiError(404, "unmapped_code")), COPY[lang]["err.notFound"], `${lang}:404`)
      assert.equal(friendlyErrorLang(lang, new ApiError(429, "unmapped_code")), COPY[lang]["err.throttled"], `${lang}:429`)
    }
    assert.match(COPY.ar["err.session"], /[\u0600-\u06FF]/)
    assert.match(COPY.ar["err.denied"], /[\u0600-\u06FF]/)
    assert.match(COPY.ar["err.notFound"], /[\u0600-\u06FF]/)
    assert.match(COPY.ar["err.throttled"], /[\u0600-\u06FF]/)
  } finally {
    hook.deregister()
  }
})

test("friendlyErrorLang maps the action contract codes and a bare 409 to the contract's own message", async () => {
  const { registerHooks } = await import("node:module")
  const { existsSync, readFileSync } = await import("node:fs")
  const { dirname, resolve } = await import("node:path")
  const { fileURLToPath, pathToFileURL } = await import("node:url")
  const ts = (await import("typescript")).default
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..")

  const hook = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (context.parentURL?.startsWith("file:") && !context.parentURL.includes("/node_modules/")) {
        if (specifier.startsWith("@/")) {
          const target = resolve(root, specifier.slice(2))
          for (const ext of ["", ".ts", ".tsx", ".mjs", ".js"]) {
            if (existsSync(target + ext)) return nextResolve(pathToFileURL(target + ext).href, context)
          }
        }
        if (specifier.startsWith("./") || specifier.startsWith("../")) {
          const base = dirname(fileURLToPath(context.parentURL))
          const target = resolve(base, specifier)
          if (!existsSync(target)) {
            for (const ext of [".ts", ".tsx", ".mjs", ".js"]) {
              if (existsSync(target + ext)) return nextResolve(pathToFileURL(target + ext).href, context)
            }
          }
        }
      }
      return nextResolve(specifier, context)
    },
    load(url, context, nextLoad) {
      if (url.endsWith(".tsx") && !url.includes("/node_modules/")) {
        const source = readFileSync(fileURLToPath(url), "utf8")
        const out = ts.transpileModule(source, {
          compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
        })
        return { format: "module", source: out.outputText, shortCircuit: true }
      }
      return nextLoad(url, context)
    },
  })

  try {
    const [{ friendlyErrorLang }, { ApiError }, { COPY }] = await Promise.all([
      import("./i18n.tsx"),
      import("./api.ts"),
      import("./copy.ts"),
    ])

    // Every code PR #22 can answer with, mapped to the copy the contract describes.
    const expected: Record<string, string> = {
      action_not_found: "err.act.notFound",
      finding_not_found: "err.act.notFound",
      action_owner_invalid: "err.act.invalid",
      action_status_invalid: "err.act.invalid",
      action_comment_invalid: "err.act.invalid",
      action_revision_conflict: "err.act.conflict",
      action_manage_not_permitted: "err.act.denied",
      action_read_not_permitted: "err.act.denied",
      action_transition_not_permitted: "err.act.transition",
      action_reference_invalid: "err.act.reference",
    }
    for (const lang of ["en", "ar"] as const) {
      const copy = COPY[lang] as Record<string, string>
      for (const [code, key] of Object.entries(expected)) {
        assert.equal(friendlyErrorLang(lang, code), copy[key], `${lang}:${code}`)
        assert.equal(friendlyErrorLang(lang, new Error(code)), copy[key], `${lang}:Error(${code})`)
      }
      // A 409 with no code the map knows still has to say "reload and retry", never the generic line.
      assert.equal(friendlyErrorLang(lang, new ApiError(409, "unmapped_code")), copy["err.act.conflict"], `${lang}:409`)
      assert.match(copy["err.act.conflict"], lang === "ar" ? /[\u0600-\u06FF]/ : /reload/i)
    }
    // The conflict line must tell the user what to do, since the UI cannot merge their edit.
    assert.match(COPY.en["err.act.conflict"], /reload/i)
  } finally {
    hook.deregister()
  }
})

test("the action detail reloads a conflicting action instead of retrying with a stale revision", async () => {
  const { readFileSync } = await import("node:fs")
  const src = readFileSync(new URL("../../components/portal/actions-real.tsx", import.meta.url), "utf8")
  // 409 handling exists for both the status move and the assignment save.
  const conflicts = src.match(/e instanceof ApiError && e\.status === 409/g) ?? []
  assert.ok(conflicts.length >= 2, `expected a 409 branch on each write path, found ${conflicts.length}`)
  assert.match(src, /refreshOpen\(open\.id\)/)
  // Reassignment and due dates go through PATCH with the revision the row was read at.
  assert.match(src, /ownerMembershipId/)
  assert.match(src, /expectedRevision: open\.revision/)
})

test("action history isolates the timestamp from the RTL row and keeps it a semantic time element", async () => {
  const { readFileSync } = await import("node:fs")
  const src = readFileSync(new URL("../../components/portal/actions-real.tsx", import.meta.url), "utf8")
  // A real <time> with a machine-readable instant, so the row carries the value and not only its format.
  assert.match(src, /<time dateTime=\{new Date\(h\.at\)\.toISOString\(\)\} dir="auto">/)
  // The timestamp keeps the locale formatting the owner asked for.
  assert.match(src, /toLocaleString\(lang === "ar" \? "ar-EG" : "en-GB"\)/)
  // Actor and timestamp are separate isolated runs, and the old single span with inline separators is gone.
  assert.match(src, /<bdi>\{h\.actorName \|\|/)
  assert.doesNotMatch(src, /\{" · "\}/)
  // The row itself is not forced to one direction.
  assert.doesNotMatch(src, /className="inspection-history"[^>]*dir=/)
})
