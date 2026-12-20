// Public settings the portal needs at build time. There are no defaults on
// purpose: a build with a missing value must fail instead of silently pointing
// at the TEST database or the staging backend.
export const REQUIRED_PUBLIC_ENV = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "NEXT_PUBLIC_BACKEND_URL",
]

export function missingPublicEnv(env) {
  return REQUIRED_PUBLIC_ENV.filter((name) => !String(env[name] ?? "").trim())
}

/**
 * The role a Supabase key was issued for, read from its own payload: "anon" for the key the browser may hold,
 * "service_role" for the one that bypasses every row policy. null when the value is not a JWT we can read.
 */
export function keyRole(key) {
  const parts = String(key ?? "").split(".")
  if (parts.length < 2) return null
  try {
    const payload = JSON.parse(Buffer.from(parts[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"))
    return typeof payload?.role === "string" ? payload.role : null
  } catch {
    return null
  }
}

export function assertPublicEnv(env) {
  const missing = missingPublicEnv(env)
  if (missing.length > 0) {
    throw new Error(`Build stopped: missing required environment variables: ${missing.join(", ")}`)
  }
  // A service_role key here would be compiled into the browser bundle and would bypass every row policy in the
  // database for anyone who reads it. The build stops instead: this is the one variable where a wrong value is
  // worse than no value at all.
  if (keyRole(env.NEXT_PUBLIC_SUPABASE_ANON_KEY) === "service_role") {
    throw new Error(
      "Build stopped: NEXT_PUBLIC_SUPABASE_ANON_KEY holds a service_role key. That key bypasses every row policy " +
        "and would be shipped to the browser; set the anon key instead.",
    )
  }
}
