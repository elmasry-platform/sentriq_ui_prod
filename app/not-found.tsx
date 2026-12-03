"use client"

import { storedLanguage } from "@/lib/sentriq/language"
import { useEffect, useState } from "react"

/** Static export: an unknown path is served this page (Cloudflare Pages serves 404.html). */
export default function NotFound() {
  const [ar, setAr] = useState(false)
  useEffect(() => { try { setAr(storedLanguage() === "ar") } catch { /* no storage: English */ } }, [])
  return <main dir={ar ? "rtl" : "ltr"} lang={ar ? "ar" : "en"} style={{ padding: 24, fontFamily: "system-ui, sans-serif" }}><h1 style={{ fontSize: 20 }}>{ar ? "الصفحة غير موجودة" : "Page not found"}</h1><p><a href="/portal/login">{ar ? "العودة إلى تسجيل الدخول" : "Back to sign in"}</a></p></main>
}
