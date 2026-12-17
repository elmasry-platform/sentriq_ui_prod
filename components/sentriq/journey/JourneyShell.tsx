"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react"
import { Building2, ChevronDown, Globe2, Languages, LogOut, Menu, ShieldCheck, X } from "lucide-react"

import { LoadingState, ErrorState, PermissionDenied } from "@/components/sentriq/states"
import { cachedCapabilities, forgetCapabilities } from "@/lib/sentriq/journey/capability-cache"
import { readSessionFacts, sessionFactsAreFresh, writeSessionFacts } from "@/lib/sentriq/journey/session-cache"
import { can, type CapabilityEnvelope } from "@/lib/sentriq/journey/capabilities"
import { isPlatformOperator, workspaceWithoutCompany } from "@/lib/sentriq/journey/entry"
import { CAPABILITY } from "@/lib/sentriq/journey/capabilities"
import {
  getMe,
  getMyTenants,
  JourneyApiError,
  type CapabilityEnvelopeResponse,
  type Me,
  type TenantChoice,
} from "@/lib/sentriq/journey/api"
import { cachedCompanyHomeDashboard } from "@/lib/sentriq/journey/dashboard-cache"
import { JourneyLangProvider, useJourneyLanguage, useJourneyT } from "@/lib/sentriq/journey/i18n"
import {
  mayEnterWorkspace,
  TENANT_BOUNDARY_NOTE,
  WORKSPACE_FALLBACK,
  WORKSPACE_GROUPS,
  WORKSPACE_HOME,
  WORKSPACE_LABELS,
  workspaceForPath,
  type Workspace,
} from "@/lib/sentriq/journey/nav"
import { usePortalSession } from "@/lib/portal/session"

export interface JourneyContext {
  accessToken: string
  email: string
  me: Me
  tenant: TenantChoice | null
  tenants: TenantChoice[]
  capabilities: CapabilityEnvelope
  /** True when the acting person holds this journey capability. Fails closed. */
  allows: (name: keyof typeof CAPABILITY) => boolean
  /**
   * The company's today, as the server computed it in the company's own timezone. Every
   * screen shares this one value; nothing derives "today" from the device.
   */
  asOfDate: string | null
  /** Publish a fresher company date when a screen loads a dashboard that carries one. */
  publishAsOfDate: (date: string | null) => void
  reload: () => void
}

export const TENANT_STORAGE_KEY = "sentriq-journey-tenant"

/**
 * Enter a tenant context: remember the company and land in its workspace. The
 * platform personas use this to cross the boundary deliberately, which is the
 * only way platform administration touches a company workspace.
 */
export function openCompanyWorkspace(companyId: string) {
  try {
    window.sessionStorage.setItem(TENANT_STORAGE_KEY, companyId)
  } catch {
    /* storage unavailable: the shell falls back to the first tenant */
  }
  window.location.assign("/company/home")
}

function initialsOf(name: string, email: string): string {
  const source = (name || email.split("@")[0] || "").trim()
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "—"
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

/**
 * Read the capability envelope for a tenant, tolerating the one case that is not a
 * failure: a signed-in account that belongs to no company yet. The route needs a
 * tenant, so asking it without one answers 400, and the shell used to turn that into
 * "We could not load your session" for a session that is perfectly good.
 */
async function readCapabilities(accessToken: string, tenantId: string | null): Promise<CapabilityEnvelope> {
  try {
    const caps = await cachedCapabilities(accessToken, tenantId)
    return { items: caps.items ?? [], delegatedSiteIds: caps.delegatedSiteIds ?? [] }
  } catch (cause) {
    if (!tenantId && cause instanceof JourneyApiError && (cause.status === 400 || cause.status === 403)) {
      return { items: [] }
    }
    throw cause
  }
}

/**
 * The journey's shell: one product frame for all three workspaces.
 *
 * It differs from the portal shell on purpose. Navigation is derived from the
 * URL prefix, the platform and company workspaces are guarded by capability
 * while HSE is open to every persona, and there is no persona switcher, review
 * banner or watermark anywhere in this chrome (acceptance criterion 13).
 */
export function JourneyShell({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle?: string
  children: (ctx: JourneyContext) => ReactNode
}) {
  const [lang, changeLang] = useJourneyLanguage()
  return (
    <JourneyLangProvider lang={lang}>
      <JourneyShellInner title={title} subtitle={subtitle} lang={lang} onLangChange={changeLang}>
        {children}
      </JourneyShellInner>
    </JourneyLangProvider>
  )
}

function JourneyShellInner({
  title,
  subtitle,
  lang,
  onLangChange,
  children,
}: {
  title: string
  subtitle?: string
  lang: "en" | "ar"
  onLangChange: (next: "en" | "ar") => void
  children: (ctx: JourneyContext) => ReactNode
}) {
  const t = useJourneyT()
  const pathname = usePathname() ?? "/"
  const workspace = workspaceForPath(pathname)
  const { session, loading: sessionLoading } = usePortalSession()

  const [me, setMe] = useState<Me | null>(null)
  const [tenants, setTenants] = useState<TenantChoice[]>([])
  const [tenantId, setTenantId] = useState<string | null>(null)
  const [envelope, setEnvelope] = useState<CapabilityEnvelope>({ items: [] })
  const [asOfDate, setAsOfDate] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(true)
  const [tick, setTick] = useState(0)
  const [navOpen, setNavOpen] = useState(false)
  const [tenantMenuOpen, setTenantMenuOpen] = useState(false)

  // An explicit retry is the one case that must go back to the server: the shared read is dropped first.
  const reload = useCallback(() => {
    forgetCapabilities()
    setTick((n) => n + 1)
  }, [])

  /**
   * A platform operator administers the portfolio and belongs to no company by design, so the
   * envelope cannot describe them: it is read per company and there is none. Their persona is what
   * opens the control plane, and it is the one thing the control plane needs.
   */
  const operator = isPlatformOperator(me)
  const tenantlessHome = workspaceWithoutCompany(me)


  useEffect(() => {
    if (sessionLoading) return
    if (!session) {
      setBusy(false)
      window.location.assign("/signin")
      return
    }
    let active = true
    setError(null)
    // The identity and the company list are facts about this session, not about this screen: on a route change they are
    // handed back from the session cache so the frame paints at once, and refreshed underneath. The first load of a
    // session has nothing cached and waits, exactly as before.
    const rememberedTenant = typeof window !== "undefined" ? window.sessionStorage.getItem(TENANT_STORAGE_KEY) : null
    const cachedFacts = readSessionFacts(session.accessToken)
    const pickTenant = (meResult: Me, list: TenantChoice[]) =>
      (rememberedTenant && list.some((tenant) => tenant.id === rememberedTenant) ? rememberedTenant : null) ??
      (meResult.companyId && list.some((tenant) => tenant.id === meResult.companyId) ? meResult.companyId : null) ??
      list[0]?.id ??
      null
    const fresh = sessionFactsAreFresh(cachedFacts)
    if (cachedFacts) {
      setMe(cachedFacts.me)
      setTenants(cachedFacts.tenants)
      setTenantId(pickTenant(cachedFacts.me, cachedFacts.tenants))
    }
    if (!fresh) setBusy(true)
    if (fresh && cachedFacts) {
      // Recent enough: the frame has everything it needs, so the screen does not pay for the two identity reads again.
      const initial = pickTenant(cachedFacts.me, cachedFacts.tenants)
      readCapabilities(session.accessToken, initial)
        .then((envelopeNow) => active && setEnvelope(envelopeNow))
        .catch((cause: unknown) => {
          if (!active) return
          setError(cause instanceof JourneyApiError ? cause.code : "identity_unavailable")
        })
        .finally(() => {
          if (active) setBusy(false)
        })
      return () => {
        active = false
      }
    }
    Promise.all([
      getMe(session.accessToken),
      // An account that belongs to no company is not a failure: the tenant list may come back empty or refused, and
      // the platform workspace opens on the persona alone. Coupling the two here left `me` unset whenever the list was
      // refused, so a platform operator had no identity for the shell to recognise and never reached the control plane.
      getMyTenants(session.accessToken).catch(() => ({ items: [] as TenantChoice[] })),
    ])
      .then(async ([meResult, tenantPage]) => {
        if (!active) return
        setMe(meResult)
        const list = tenantPage.items ?? []
        setTenants(list)
        writeSessionFacts(session.accessToken, { me: meResult, tenants: list })
        const initial = pickTenant(meResult, list)
        setTenantId(initial)
        const envelopeNow = await readCapabilities(session.accessToken, initial)
        if (!active) return
        setEnvelope(envelopeNow)
      })
      .catch((cause) => {
        if (!active) return
        if (cause instanceof JourneyApiError && cause.status === 401) {
          window.location.assign("/signin")
          return
        }
        // Keep the code, not the prose: a blocked or unreachable request must not be reported
        // as a session failure, and the render below is where that distinction is made.
        setError(cause instanceof JourneyApiError ? cause.code : "identity_unavailable")
      })
      .finally(() => {
        if (active) setBusy(false)
      })
    return () => {
      active = false
    }
  }, [session, sessionLoading, tick])

  // One company date for the whole journey. The dashboard is the payload that carries it,
  // computed in the company's timezone; a failure leaves it null rather than guessing.
  useEffect(() => {
    if (!session || !tenantId) {
      setAsOfDate(null)
      return
    }
    let active = true
    cachedCompanyHomeDashboard({ accessToken: session.accessToken, tenantId })
      .then((data) => active && setAsOfDate(data.asOfDate ?? null))
      .catch(() => active && setAsOfDate(null))
    return () => {
      active = false
    }
  }, [session, tenantId])

  useEffect(() => {
    if (!session || !tenantId) return
    let active = true
    cachedCapabilities(session.accessToken, tenantId)
      .then((caps: CapabilityEnvelopeResponse) => {
        if (!active) return
        setEnvelope({ items: caps.items ?? [], delegatedSiteIds: caps.delegatedSiteIds ?? [] })
        window.sessionStorage.setItem(TENANT_STORAGE_KEY, tenantId)
      })
      .catch(() => {
        if (!active) return
        // A capability read that fails is a closed door, never an open one.
        setEnvelope({ items: [] })
      })
    return () => {
      active = false
    }
  }, [session, tenantId])

  useEffect(() => {
    setNavOpen(false)
    setTenantMenuOpen(false)
  }, [pathname])

  // An operator with no company is not stuck: the control plane is their workspace. Send them there
  // once, after the identity has loaded, instead of leaving them on a company screen with no company.
  useEffect(() => {
    if (busy || !tenantlessHome || tenantId) return
    if (workspace === "platform") return
    window.location.assign(tenantlessHome)
  }, [busy, tenantlessHome, tenantId, workspace])

  useEffect(() => {
    document.title = `${t(title)} · SENTRIQ`
  }, [t, title])

  const entry = useMemo(
    () => ({
      platform: operator || can(envelope, CAPABILITY.accessPlatformWorkspace).allowed,
      company: can(envelope, CAPABILITY.accessCompanyWorkspace).allowed,
    }),
    [envelope, operator],
  )

  const allowedHere = mayEnterWorkspace(workspace, entry)
  const tenant = tenants.find((row) => row.id === tenantId) ?? null
  const groups = WORKSPACE_GROUPS[workspace]

  if (sessionLoading || busy) {
    return (
      <div className="min-h-screen bg-[var(--sq-canvas)] p-6">
        <LoadingState label={t("Loading")} />
      </div>
    )
  }

  if (!session) {
    // The effect above is already sending this browser to /signin. Say nothing about the
    // session: "We could not load your session" is for a real failure, not for a visitor.
    return (
      <div className="min-h-screen bg-[var(--sq-canvas)] p-6">
        <LoadingState label={t("Loading")} />
      </div>
    )
  }

  if (error === "capability_denied") {
    // The envelope refused this company outright: the account is not a member. That is not a
    // session problem and must not be reported as one.
    return (
      <div className="min-h-screen bg-[var(--sq-canvas)] p-6">
        <PermissionDenied
          title={t("This company is not open to your account")}
          reason={t("Your account is not a member of this company. Open a company you belong to, or ask an administrator for an invitation.")}
          backHref={entry.platform ? "/platform/overview" : WORKSPACE_HOME.hse}
          backLabel={entry.platform ? t("Open Platform Workspace") : t("Open HSE Workspace")}
        />
      </div>
    )
  }

  if (error || !me) {
    // A request the browser could not deliver (a blocked origin, no connection, a timeout) is not
    // a session problem, and telling someone their session failed sends them to sign in again for
    // nothing. Each failure gets its own words.
    const unreachable = error === "request_offline" || error === "request_timeout"
    return (
      <div className="min-h-screen bg-[var(--sq-canvas)] p-6">
        <ErrorState
          title={t(unreachable ? "We could not reach the server" : "We could not load your session")}
          onRetry={reload}
          retryLabel={t("Try again")}
        />
      </div>
    )
  }

  if (!tenantId && !(tenantlessHome && workspace === "platform")) {
    if (tenantlessHome) {
      // The effect above is already sending this operator to the control plane.
      return (
        <div className="min-h-screen bg-[var(--sq-canvas)] p-6">
          <LoadingState label={t("Loading")} />
        </div>
      )
    }
    // A signed-in account with no company is a workspace question, not a session failure.
    return (
      <div className="min-h-screen bg-[var(--sq-canvas)] p-6">
        <PermissionDenied
          title={t("No workspace to open yet")}
          reason={t("Your account is not a member of a company yet. Open the platform workspace if you administer it, or ask an administrator for an invitation.")}
          backHref={entry.platform ? "/platform/overview" : "/signin"}
          backLabel={entry.platform ? t("Open Platform Workspace") : t("Back to sign in")}
        />
      </div>
    )
  }

  if (!allowedHere) {
    return (
      <div className="min-h-screen bg-[var(--sq-canvas)] p-6">
        <PermissionDenied
          title={t("This workspace is not open to your role")}
          reason={t("Your access envelope does not include this workspace.")}
          backHref={WORKSPACE_HOME.hse}
          backLabel={t("Open HSE Workspace")}
        />
      </div>
    )
  }

  const context: JourneyContext = {
    accessToken: session.accessToken,
    email: session.email,
    me,
    tenant,
    tenants,
    capabilities: envelope,
    allows: (name) => can(envelope, CAPABILITY[name]).allowed,
    asOfDate,
    publishAsOfDate: setAsOfDate,
    reload,
  }

  return (
    <div className="min-h-screen bg-[var(--sq-canvas)] text-[var(--sq-ink-900)]" dir={lang === "ar" ? "rtl" : "ltr"}>
      <header className="sticky top-0 z-30 bg-[var(--sq-navy-900)] text-white">
        <div className="flex h-14 items-center gap-3 px-3 sm:px-4">
          <button
            type="button"
            className="rounded p-1.5 hover:bg-white/10 lg:hidden"
            style={{ backgroundColor: "transparent", color: "rgba(255,255,255,0.8)" }}
            aria-label={t("Toggle navigation menu")}
            aria-expanded={navOpen}
            onClick={() => setNavOpen((open) => !open)}
          >
            {navOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          <Link href={WORKSPACE_HOME[workspace]} className="flex items-center gap-2">
            <span className="grid h-6 w-6 place-items-center rounded-[3px] bg-[var(--sq-coral-600)] text-[11px] font-bold">S</span>
            <span className="text-sm font-semibold tracking-wide">SENTRIQ</span>
          </Link>

          <nav aria-label={t("Workspace switcher")} className="ms-2 hidden items-center gap-1 rounded-[6px] bg-white/10 p-1 sm:flex">
            {(["platform", "company", "hse"] as Workspace[]).map((target) => {
              const enterable = mayEnterWorkspace(target, entry)
              const active = workspace === target
              if (!enterable) return null
              return (
                <Link
                  key={target}
                  href={WORKSPACE_HOME[target]}
                  aria-current={active ? "page" : undefined}
                  className="rounded-[4px] px-2.5 py-1 text-xs font-semibold"
                  style={active ? { backgroundColor: "#ffffff", color: "#142234" } : { color: "rgba(255,255,255,0.85)" }}
                >
                  {t(WORKSPACE_LABELS[target])}
                </Link>
              )
            })}
          </nav>

          <div className="ms-auto flex shrink-0 items-center gap-2">
            <div className="relative">
              <button
                type="button"
                className="flex items-center gap-1.5 rounded-[6px] px-2 py-1 text-xs hover:bg-white/10"
              style={{ backgroundColor: "transparent", color: "rgba(255,255,255,0.92)" }}
                aria-haspopup="listbox"
                aria-expanded={tenantMenuOpen}
                aria-label={t("Active tenant company")}
                onClick={() => setTenantMenuOpen((open) => !open)}
                disabled={tenants.length === 0}
              >
                <Building2 className="h-4 w-4" aria-hidden="true" />
                <span className="max-w-[9rem] truncate">{tenant ? (lang === "ar" && tenant.nameAr ? tenant.nameAr : tenant.name) : t("No company")}</span>
                {tenant ? (
                  <bdi dir="ltr" className="font-mono text-[11px] text-white/70">
                    {tenant.code}
                  </bdi>
                ) : null}
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              {tenantMenuOpen && tenants.length > 0 ? (
                <ul role="listbox" className="absolute end-0 z-40 mt-1 w-64 overflow-hidden rounded-[6px] border border-[var(--sq-border)] bg-white py-1 text-[var(--sq-ink-900)] shadow-lg">
                  {tenants.map((row) => (
                    <li key={row.id} role="option" aria-selected={row.id === tenantId}>
                      <button
                        type="button"
                        className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-start text-sm hover:bg-[var(--sq-surface-subtle)] ${row.id === tenantId ? "font-semibold" : ""}`}
                        onClick={() => {
                          setTenantId(row.id)
                          setTenantMenuOpen(false)
                        }}
                      >
                        <span className="truncate">{row.name}</span>
                        <bdi dir="ltr" className="font-mono text-[11px] text-[var(--sq-ink-600)]">
                          {row.code}
                        </bdi>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>

            <button
              type="button"
              className="flex items-center gap-1.5 rounded-[6px] px-2 py-1 text-xs hover:bg-white/10"
              style={{ backgroundColor: "transparent", color: "rgba(255,255,255,0.92)" }}
              onClick={() => onLangChange(lang === "en" ? "ar" : "en")}
              aria-label={lang === "en" ? "العربية" : "English"}
            >
              <Languages className="h-4 w-4" aria-hidden="true" />
              <span className="hidden md:inline">{lang === "en" ? "العربية" : "English"}</span>
            </button>

            <div className="flex items-center gap-1.5 rounded-full bg-white/10 px-1.5 py-1">
              <span className="grid h-6 w-6 place-items-center rounded-full bg-white text-[10px] font-bold text-[var(--sq-navy-900)]">
                {initialsOf(me.name, me.email)}
              </span>
              <span className="hidden max-w-[8rem] truncate text-xs sm:inline">{lang === "ar" && me.nameAr ? me.nameAr : me.name}</span>
            </div>

            <Link href="/signin" className="rounded p-1.5 hover:bg-white/10" style={{ backgroundColor: "transparent", color: "rgba(255,255,255,0.8)" }} aria-label={t("Sign out")}>
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {workspace !== "platform" && tenant ? (
          <div className="flex items-center gap-2 border-t border-white/10 px-4 py-1.5 text-[11px] text-white/75 sm:hidden">
            <Globe2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t("Active isolated tenant context")}</span>
            <bdi dir="ltr" className="font-mono">
              {tenant.code}
            </bdi>
          </div>
        ) : null}
      </header>

      <div className="mx-auto flex w-full max-w-[1500px] items-start gap-0">
        <aside
          className={`${navOpen ? "block" : "hidden"} w-full shrink-0 border-e border-[var(--sq-border)] bg-white lg:block lg:w-[248px]`}
        >
          <nav aria-label={t("Primary")} className="px-2 py-3">
            {groups.map((group) => (
              <div key={group.title} className="mb-4">
                <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--sq-ink-600)]">
                  {t(group.title)}
                </p>
                <ul className="space-y-0.5">
                  {group.items.map((item) => {
                    const active = pathname === item.route || pathname.startsWith(`${item.route}/`)
                    return (
                      <li key={item.route}>
                        <Link
                          href={item.route}
                          aria-current={active ? "page" : undefined}
                          className={`flex items-center justify-between gap-2 rounded-[5px] px-2 py-1.5 text-sm ${
                            active
                              ? "bg-[var(--sq-blue-50)] font-semibold text-[var(--sq-blue-700)]"
                              : "text-[var(--sq-ink-900)] hover:bg-[var(--sq-surface-subtle)]"
                          }`}
                        >
                          <span className="truncate">{t(item.label)}</span>
                          {item.chip ? (
                            <span className="rounded-[3px] border border-[var(--sq-border)] bg-[var(--sq-surface-subtle)] px-1 text-[10px] font-semibold text-[var(--sq-ink-600)]">
                              {t(item.chip)}
                            </span>
                          ) : null}
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}

            {workspace === "platform" ? (
              <div className="mx-2 mt-4 rounded-[6px] border border-[var(--sq-border)] bg-[var(--sq-surface-subtle)] p-2">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--sq-ink-700)]">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  {t(TENANT_BOUNDARY_NOTE)}
                </p>
                <p className="mt-1 text-[11px] leading-snug text-[var(--sq-ink-600)]">
                  {t("Platform Administration governs tenant provisioning and entitlements separately from daily company HSE operations.")}
                </p>
              </div>
            ) : null}
          </nav>
        </aside>

        <main className="min-w-0 flex-1 px-3 py-4 sm:px-5 sm:py-6">
          <div className="mb-4">
            <h1 className="text-xl font-semibold text-[var(--sq-ink-950)]">{t(title)}</h1>
            {subtitle ? <p className="mt-1 text-sm text-[var(--sq-ink-600)]">{t(subtitle)}</p> : null}
          </div>
          {children(context)}
        </main>
      </div>

      <Link className="sr-only" href={WORKSPACE_FALLBACK}>
        {t("Company Home")}
      </Link>
    </div>
  )
}
