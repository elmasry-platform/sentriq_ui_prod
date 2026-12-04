"use client"

import Link from "next/link"
import { useEffect } from "react"
import { t, useStoredPortalLang } from "@/lib/portal/i18n"

/** Static export: an unknown path is served this page (Cloudflare Pages serves 404.html). */
export default function NotFound() {
  const [lang] = useStoredPortalLang()
  const rtl = lang === "ar"
  const title = t(lang, "notFound.title")

  useEffect(() => {
    document.title = `${title} · SENTRIQ`
  }, [title])

  return (
    <main className={`platform-login${rtl ? " is-rtl" : ""}`} dir={rtl ? "rtl" : "ltr"} lang={lang}>
      <div className="platform-login-card">
        <div className="platform-login-brand">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 32 32" fill="none">
              <path d="M23.5 6.5H13.2a6.7 6.7 0 0 0 0 13.4h5.6a6.7 6.7 0 0 1 0 13.4H8.5" transform="translate(0 -3.9)" stroke="currentColor" strokeWidth="2.1" strokeLinecap="square" />
              <circle cx="24" cy="4.8" r="2.1" fill="#D46A43" />
            </svg>
          </span>
          <h1>{title}</h1>
        </div>
        <div className="panel platform-login-form">
          <p className="platform-muted">{t(lang, "notFound.body")}</p>
          <Link className="button-primary platform-login-submit" href="/portal/login">
            {t(lang, "notFound.cta")}
          </Link>
        </div>
      </div>
    </main>
  )
}
