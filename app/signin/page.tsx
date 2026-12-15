import { redirect } from "next/navigation"

/**
 * S01 — session entry.
 *
 * The prototype's /signin is a review utility: seven persona cards, a tenant
 * selector and a seed reset. Acceptance criterion 13 says none of that ships, so
 * this route is the real door: it hands over to the app's authenticated sign-in.
 */
export default function SignInPage() {
  redirect("/portal/login")
}
