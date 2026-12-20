import test from "node:test"
import assert from "node:assert/strict"
// @ts-ignore plain module shared with next.config.mjs
import { assertPublicEnv, keyRole, missingPublicEnv } from "./env-check.mjs"

const full = {
  NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
  NEXT_PUBLIC_BACKEND_URL: "https://api.example",
}

test("a complete environment passes", () => {
  assert.deepEqual(missingPublicEnv(full), [])
  assert.doesNotThrow(() => assertPublicEnv(full))
})

test("each missing or blank variable fails the build and is named", () => {
  assert.throws(() => assertPublicEnv({}), /NEXT_PUBLIC_SUPABASE_URL.*NEXT_PUBLIC_SUPABASE_ANON_KEY.*NEXT_PUBLIC_BACKEND_URL/)
  assert.throws(() => assertPublicEnv({ ...full, NEXT_PUBLIC_BACKEND_URL: "  " }), /NEXT_PUBLIC_BACKEND_URL/)
})

const b64url = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_")
const jwtFor = (role: string) => `${b64url({ alg: "HS256", typ: "JWT" })}.${b64url({ iss: "supabase", role })}.signature`

test("the role is read from the key itself", () => {
  assert.equal(keyRole(jwtFor("anon")), "anon")
  assert.equal(keyRole(jwtFor("service_role")), "service_role")
  assert.equal(keyRole("not-a-jwt"), null)
  assert.equal(keyRole(undefined), null)
})

test("a service_role key stops the build and says why", () => {
  assert.throws(() => assertPublicEnv({ ...full, NEXT_PUBLIC_SUPABASE_ANON_KEY: jwtFor("service_role") }), /service_role key/)
})

test("the anon key passes, and so does a value that is not a JWT at all", () => {
  assert.doesNotThrow(() => assertPublicEnv({ ...full, NEXT_PUBLIC_SUPABASE_ANON_KEY: jwtFor("anon") }))
  assert.doesNotThrow(() => assertPublicEnv(full))
})
