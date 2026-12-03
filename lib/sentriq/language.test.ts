import test from "node:test"
import assert from "node:assert/strict"
import { LANGUAGE_KEY, LANGUAGE_BOOT_SCRIPT, readLanguage, writeLanguage } from "./language.ts"
const mem = (init: Record<string, string> = {}) => { const m = new Map(Object.entries(init)); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) } } }
test("one setting: writing sets the unified key and both older keys, every reader agrees", () => {
  const l = mem(), s = mem(); writeLanguage("ar", l, s)
  for (const k of [LANGUAGE_KEY, "sentriq-portal-lang", "sentriq-demo-language"]) { assert.equal(l.m.get(k), "ar"); assert.equal(s.m.get(k), "ar") }
  writeLanguage("en", l, s); assert.equal(readLanguage(l, s), "en"); assert.equal(l.m.get("sentriq-portal-lang"), "en")
})
test("old single-key storage is still read; junk is English; the unified key wins", () => {
  assert.equal(readLanguage(mem({ "sentriq-portal-lang": "ar" })), "ar"); assert.equal(readLanguage(mem({ "sentriq-demo-language": "ar" })), "ar")
  assert.equal(readLanguage(mem({ [LANGUAGE_KEY]: "en", "sentriq-portal-lang": "ar" })), "en"); assert.equal(readLanguage(mem({ [LANGUAGE_KEY]: "fr" })), "en"); assert.equal(readLanguage(mem()), "en")
  assert.equal(readLanguage(mem(), mem({ "sentriq-demo-language": "ar" })), "ar")
})
test("boot script (runs on every route before paint) sets lang and dir from the stored language, EN and AR", () => {
  for (const [stored, lang, dir] of [["ar", "ar", "rtl"], ["en", "en", "ltr"], [null, "en", "ltr"]] as const) {
    const ls = mem(stored ? { "sentriq-portal-lang": stored } : {}); const el: { lang: string; dir: string } = { lang: "", dir: "" }
    new Function("localStorage", "document", LANGUAGE_BOOT_SCRIPT)(ls, { documentElement: el })
    assert.equal(el.lang, lang); assert.equal(el.dir, dir); if (stored) assert.equal(ls.m.get(LANGUAGE_KEY), stored)
  }
})

test("first visit with nothing saved is English LTR; a saved Arabic choice still wins (all readers)", async () => {
  const { readLanguage, LANGUAGE_BOOT_SCRIPT, writeLanguage } = await import("./language.ts")
  const mk = () => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } }
  assert.equal(readLanguage(mk(), mk()), "en")
  const l = mk(); writeLanguage("ar", l, mk()); assert.equal(readLanguage(l, mk()), "ar")
  const run = (stored: Record<string, string>) => { const el = { lang: "x", dir: "x" }; new Function("localStorage", "document", LANGUAGE_BOOT_SCRIPT)({ getItem: (k: string) => stored[k] ?? null, setItem() {} }, { documentElement: el }); return el }
  assert.deepEqual(run({}), { lang: "en", dir: "ltr" }); assert.deepEqual(run({ "sentriq-lang": "ar" }), { lang: "ar", dir: "rtl" })
})
