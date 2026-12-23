"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react"
import {
  Building2,
  ChevronDown,
  Globe2,
  LogOut,
  Menu,
  Shield,
  ShieldCheck,
  X,
} from "lucide-react"

import { LoadingState, ErrorState, PermissionDenied } from "@/components/sentriq/states"
import { SuspendedCompany } from "@/components/sentriq/journey/SuspendedCompany"
import { isCompanySuspended, isSuspendedRefusal } from "@/lib/sentriq/journey/suspended"
import { cachedCapabilities, forgetCapabilities } from "@/lib/sentriq/journey/capability-cache"
import { readSessionFacts, sessionFactsAreFresh, writeSessionFacts } from "@/lib/sentriq/journey/session-cache"
import { can, mayWrite, type CapabilityEnvelope } from "@/lib/sentriq/journey/capabilities"
import { isPlatformOperator, capabilityTenantFor, workspaceWithoutCompany } from "@/lib/sentriq/journey/entry"
import { CAPABILITY } from "@/lib/sentriq/journey/capabilities"
import {
  enterPlatformCompany,
  getMe,
  getMyTenants,
  JourneyApiError,
  type CapabilityEnvelopeResponse,
  type JourneyCallOptions,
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
  visibleGroups,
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
/** The name and code of a company the platform owner entered, which is not in the caller's own tenant list. */
export const TENANT_LABEL_STORAGE_KEY = "sentriq-journey-tenant-label"

/**
 * Enter a tenant context: remember the company and land in its workspace. The
 * platform personas use this to cross the boundary deliberately, which is the
 * only way platform administration touches a company workspace.
 */
export function openCompanyWorkspace(companyId: string, label?: { name: string; code: string }) {
  try {
    window.sessionStorage.setItem(TENANT_STORAGE_KEY, companyId)
    if (label) window.sessionStorage.setItem(TENANT_LABEL_STORAGE_KEY, JSON.stringify(label))
    else window.sessionStorage.removeItem(TENANT_LABEL_STORAGE_KEY)
  } catch {
    /* storage unavailable: the shell falls back to the first tenant */
  }
  window.location.assign("/company/home")
}

/**
 * Enter a company the way the product means it to happen: the entry call is made first, so the database records the
 * entry and the audit trail carries it, and the frame then lands inside with the name and code the entry answered.
 * Without the label the shell has no company to show, and the read-only marker has nothing to describe.
 */
export async function enterCompanyWorkspace(companyId: string, options: JourneyCallOptions) {
  const entered = await enterPlatformCompany(companyId, options)
  openCompanyWorkspace(companyId, { name: entered.name, code: entered.code })
}

/** The company the platform owner entered, as the entry call described it. Null when this is an ordinary session. */
function readEnteredLabel(tenantId: string): TenantChoice | null {
  try {
    const raw = window.sessionStorage.getItem(TENANT_LABEL_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { name?: unknown; code?: unknown }
    if (typeof parsed.name !== "string" || typeof parsed.code !== "string") return null
    return { id: tenantId, name: parsed.name, nameAr: null, code: parsed.code } as TenantChoice
  } catch {
    return null
  }
}

function initialsOf(name: string, email: string): string {
  const source = (name || email.split("@")[0] || "").trim()
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "—"
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function SentriqHexMark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M16 2.2L28.2 9.2V22.8L16 29.8L3.8 22.8V9.2L16 2.2Z"
        fill="#D9461F"
        stroke="#EE5F39"
        strokeWidth="0.8"
      />
      <path
        d="M21.2 11.2H13.4C11.9 11.2 10.8 12.2 10.8 13.5C10.8 14.9 11.9 15.8 13.4 15.8H18.6C20.1 15.8 21.2 16.8 21.2 18.2C21.2 19.6 20.1 20.8 18.6 20.8H10.8"
        stroke="#FAF8F4"
        strokeWidth="2.4"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  )
}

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
 * The journey's shell: Unified Industrial Editorial Architecture
 * (Slim Obsidian Utility Rail + Calm Warm Ivory Sidebar + Architectural Paper Top Bar)
 * across all three workspaces, preserving 100% of capability guards, tenant isolation, and EN/AR RTL behavior.
 */
export function JourneyShell({
  title,
  subtitle,
  hidePageHeading = false,
  fullBleed = false,
  calmChrome: _calmChrome = true,
  children,
}: {
  title: string
  subtitle?: string
  hidePageHeading?: boolean
  fullBleed?: boolean
  calmChrome?: boolean
  children: (ctx: JourneyContext) => ReactNode
}) {
  void _calmChrome
  const [lang, changeLang] = useJourneyLanguage()
  return (
    <JourneyLangProvider lang={lang}>
      <JourneyShellInner
        title={title}
        subtitle={subtitle}
        hidePageHeading={hidePageHeading}
        fullBleed={fullBleed}
        lang={lang}
        onLangChange={changeLang}
      >
        {children}
      </JourneyShellInner>
    </JourneyLangProvider>
  )
}

function JourneyShellInner({
  title,
  subtitle,
  hidePageHeading,
  fullBleed,
  lang,
  onLangChange,
  children,
}: {
  title: string
  subtitle?: string
  hidePageHeading: boolean
  fullBleed: boolean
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

  const reload = useCallback(() => {
    forgetCapabilities()
    setTick((n) => n + 1)
  }, [])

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
      // A platform operator keeps the company it entered even though it holds no membership there: the entry call
      // recorded it, and api.my_capabilities answers that caller read-only for it. Everyone else keeps the rule that
      // a remembered tenant must still be one of their own.
      (rememberedTenant && (list.some((tenant) => tenant.id === rememberedTenant) || isPlatformOperator(meResult))
        ? rememberedTenant
        : null) ??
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
      readCapabilities(session.accessToken, capabilityTenantFor(workspace, cachedFacts.me, initial))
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
        const envelopeNow = await readCapabilities(session.accessToken, capabilityTenantFor(workspace, meResult, initial))
        if (!active) return
        setEnvelope(envelopeNow)
      })
      .catch((cause) => {
        if (!active) return
        if (cause instanceof JourneyApiError && cause.status === 401) {
          window.location.assign("/signin")
          return
        }
        setError(cause instanceof JourneyApiError ? cause.code : "identity_unavailable")
      })
      .finally(() => {
        if (active) setBusy(false)
      })
    return () => {
      active = false
    }
  }, [session, sessionLoading, tick, workspace])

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
    // Same rule as the session read: the platform workspace asks for platform capabilities, not the remembered
    // company's, so this effect cannot overwrite the console's envelope with an empty company answer.
    cachedCapabilities(session.accessToken, capabilityTenantFor(workspace, me, tenantId))
      .then((caps: CapabilityEnvelopeResponse) => {
        if (!active) return
        setEnvelope({ items: caps.items ?? [], delegatedSiteIds: caps.delegatedSiteIds ?? [] })
        window.sessionStorage.setItem(TENANT_STORAGE_KEY, tenantId)
      })
      .catch(() => {
        if (!active) return
        setEnvelope({ items: [] })
      })
    return () => {
      active = false
    }
  }, [session, tenantId, workspace, me])

  useEffect(() => {
    setNavOpen(false)
    setTenantMenuOpen(false)
  }, [pathname])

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
  // A platform owner enters a company it does not belong to: the company is deliberately not in `tenants`, so the
  // label it entered with is what the frame shows, and the marker says whose access this is.
  const ownerEntry =
    operator && tenantId && !tenants.some((row) => row.id === tenantId)
      ? readEnteredLabel(tenantId)
      : null
  const tenant = tenants.find((row) => row.id === tenantId) ?? ownerEntry
  // An item the caller's envelope cannot open is not offered. Module Availability is read behind
  // core.entitlements.read, and a company_admin without it got a nav entry whose only outcome was
  // "Module availability could not load" - a screen the server refuses should not be in the sidebar.
  const groups = useMemo(
    () => visibleGroups(workspace, (key) => can(envelope, CAPABILITY[key]).allowed),
    [workspace, envelope],
  )

  if (sessionLoading || busy) {
    return (
      <div className="min-h-screen bg-[#F2EFE8] p-6">
        <LoadingState label={t("Loading")} />
      </div>
    )
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-[#F2EFE8] p-6">
        <LoadingState label={t("Loading")} />
      </div>
    )
  }

  if (error === "capability_denied") {
    return (
      <div className="min-h-screen bg-[#F2EFE8] p-6">
        <PermissionDenied
          title={t("This company is not open to your account")}
          reason={t("Your account is not a member of this company. Open a company you belong to, or ask an administrator for an invitation.")}
          backHref={entry.platform ? "/platform/overview" : WORKSPACE_HOME.hse}
          backLabel={entry.platform ? t("Open Platform Workspace") : t("Open HSE Workspace")}
        />
      </div>
    )
  }

  // A suspended company closes the workspace: the member is signed in, the company is not open. The company row stays
  // readable by its own members (202612200021) exactly so this screen can name it instead of showing empty lists, and
  // the backend answers company_suspended on every company-scoped call behind it. The control plane is not gated here:
  // an operator manages a suspended company from the console, which is how it gets re-enabled.
  if (isSuspendedRefusal(error) || (workspace !== "platform" && isCompanySuspended(tenant))) {
    return <SuspendedCompany tenant={tenant} platformEntry={entry.platform} />
  }

  if (error || !me) {
    const unreachable = error === "request_offline" || error === "request_timeout"
    return (
      <div className="min-h-screen bg-[#F2EFE8] p-6">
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
      return (
        <div className="min-h-screen bg-[#F2EFE8] p-6">
          <LoadingState label={t("Loading")} />
        </div>
      )
    }
    return (
      <div className="min-h-screen bg-[#F2EFE8] p-6">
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
      <div className="min-h-screen bg-[#F2EFE8] p-6">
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
    // A write control asks mayWrite: the owner's read-only entry allows the surface but never the change.
    allows: (name) => mayWrite(envelope, CAPABILITY[name]).allowed,
    asOfDate,
    publishAsOfDate: setAsOfDate,
    reload,
  }

  const workspaceSubtitle =
    workspace === "platform"
      ? lang === "ar"
        ? "مستوى المنصة العالمية"
        : "GLOBAL SAAS PLANE"
      : workspace === "company"
        ? lang === "ar"
          ? "حوكمة المنشأة"
          : "COMPANY GOVERNANCE"
        : lang === "ar"
          ? "السلامة الصناعية"
          : "INDUSTRIAL QHSE"

  const WORKSPACE_ICONS: Record<Workspace, typeof Globe2> = {
    platform: Globe2,
    company: Building2,
    hse: Shield,
  }

  const utilityRail = (
    <div className="flex h-full w-[56px] shrink-0 flex-col items-center justify-between border-e border-[#1E232B] bg-[#0E1013] py-3.5 text-[#94A3B8]">
      <div className="flex w-full flex-col items-center gap-4">
        <Link
          href={WORKSPACE_HOME[workspace]}
          title="SENTRIQ"
          className="inline-flex h-10 w-10 items-center justify-center rounded-[6px] transition-opacity hover:opacity-90"
        >
          <SentriqHexMark size={26} />
        </Link>

        <div className="h-px w-6 bg-[#1F242D]" aria-hidden="true" />

        <nav aria-label={t("Workspace switcher")} className="flex w-full flex-col items-center gap-1.5">
          {(["platform", "company", "hse"] as Workspace[]).map((target) => {
            const enterable = mayEnterWorkspace(target, entry)
            if (!enterable) return null
            const active = workspace === target
            const Icon = WORKSPACE_ICONS[target]
            return (
              <Link
                key={target}
                href={WORKSPACE_HOME[target]}
                aria-current={active ? "page" : undefined}
                title={t(WORKSPACE_LABELS[target])}
                aria-label={t(WORKSPACE_LABELS[target])}
                className={`relative flex h-9 w-9 items-center justify-center rounded-[6px] transition-colors ${
                  active
                    ? "bg-[#1B2028] text-[#FAF8F4]"
                    : "text-[#8C95A6] hover:bg-[#161A20] hover:text-[#E5E7EB]"
                }`}
              >
                {active ? (
                  <span
                    className="absolute start-0 top-1.5 bottom-1.5 w-[2px] rounded-e-sm bg-[#D9461F]"
                    aria-hidden="true"
                  />
                ) : null}
                <Icon className="h-[17px] w-[17px]" aria-hidden="true" />
              </Link>
            )
          })}
        </nav>
      </div>

      <div className="flex flex-col items-center gap-2">
        <Link
          href="/signin"
          aria-label={t("Sign out")}
          title={t("Sign out")}
          className="flex h-9 w-9 items-center justify-center rounded-[6px] text-[#8C95A6] transition-colors hover:bg-[#161A20] hover:text-[#FAF8F4]"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
        </Link>

        <div
          title={lang === "ar" && me.nameAr ? me.nameAr : me.name}
          className="grid h-8 w-8 place-items-center rounded-full border border-[#2A303B] bg-[#161A20] font-mono text-[11px] font-medium text-[#FAF8F4]"
        >
          {initialsOf(me.name, me.email)}
        </div>
      </div>
    </div>
  )

  const contextualSidebar = (
    <div className="flex h-full w-[216px] shrink-0 flex-col border-e border-[#DDD7CA] bg-[#F5F2EB] text-[#14171D]">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#DDD7CA] px-4">
        <div className="min-w-0">
          <bdi dir="ltr" className="block text-[13.5px] font-semibold tracking-[0.14em] text-[#14171D]">
            SENTRIQ
          </bdi>
          <p
            className={`mt-0.5 truncate text-[#7A756A] ${
              lang === "ar"
                ? "text-[11px] font-normal"
                : "font-mono text-[10px] font-normal uppercase tracking-[0.09em]"
            }`}
          >
            {workspaceSubtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setNavOpen(false)}
          aria-label={t("Toggle navigation menu")}
          className="inline-flex h-8 w-8 items-center justify-center rounded-[5px] text-[#5B564D] hover:bg-[#ECE8DF] lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav aria-label={t("Primary")} className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        {groups.map((group) => (
          <div key={group.title} className="space-y-1">
            <p
              className={`px-2.5 pb-1 text-[#7A756A] ${
                lang === "ar"
                  ? "text-[11.5px] font-medium"
                  : "text-[11px] font-medium uppercase tracking-[0.07em]"
              }`}
            >
              {t(group.title)}
            </p>
            <ul className="m-0 list-none space-y-0.5 p-0">
              {group.items.map((item) => {
                const active = pathname === item.route || pathname.startsWith(`${item.route}/`)
                return (
                  <li key={item.route} className="m-0 list-none p-0">
                    <Link
                      href={item.route}
                      aria-current={active ? "page" : undefined}
                      className={`relative flex min-h-[34px] items-center justify-between gap-2 rounded-[5px] px-2.5 py-1.5 text-[13.5px] transition-colors ${
                        active
                          ? "bg-[#ECE8DF] font-semibold text-[#14171D]"
                          : item.chip
                            ? "font-normal text-[#7A756A] hover:bg-[#ECE8DF]/65 hover:text-[#14171D]"
                            : "font-normal text-[#3D424D] hover:bg-[#ECE8DF]/65 hover:text-[#14171D]"
                      }`}
                    >
                      {active ? (
                        <span
                          className="absolute start-0 top-1.5 bottom-1.5 w-[2px] rounded-e-sm bg-[#D9461F]"
                          aria-hidden="true"
                        />
                      ) : null}
                      <span className="truncate">{t(item.label)}</span>
                      {item.chip ? (
                        <span className="shrink-0 text-[11px] font-normal text-[#7A756A]">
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
          <div className="rounded-[6px] border border-[#DDD7CA] bg-[#FAF8F4] p-3">
            <p className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#14171D]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#147A5E]" aria-hidden="true" />
              <span>{t(TENANT_BOUNDARY_NOTE)}</span>
            </p>
            <p className="mt-1 text-[11.5px] leading-relaxed text-[#5B564D]">
              {t("Platform Administration governs tenant provisioning and entitlements separately from daily company HSE operations.")}
            </p>
          </div>
        ) : null}
      </nav>

      <div className="border-t border-[#DDD7CA] px-4 py-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#147A5E]" aria-hidden="true" />
          <span
            className={`truncate text-[#5B564D] ${
              lang === "ar"
                ? "text-[11.5px] font-medium"
                : "font-mono text-[10.5px] font-medium uppercase tracking-[0.04em]"
            }`}
          >
            {workspace === "platform"
              ? lang === "ar"
                ? "عزل RLS نشط"
                : "RLS ISOLATION: ACTIVE"
              : tenant
                ? `${tenant.code} · RLS`
                : "SYSTEM NOMINAL"}
          </span>
        </div>
      </div>
    </div>
  )

  return (
    <div
      className={`flex min-h-screen bg-[#F2EFE8] text-[#14171D] ${lang === "ar" ? "is-rtl" : ""}`}
      dir={lang === "ar" ? "rtl" : "ltr"}
    >
      {/* Desktop Dual-Rail Sidebar */}
      <aside className="hidden shrink-0 lg:block">
        <div className="sticky top-0 flex h-screen">
          {utilityRail}
          {contextualSidebar}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {navOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label={t("Primary")}>
          <div className="flex shrink-0 shadow-xl">
            {utilityRail}
            {contextualSidebar}
          </div>
          <button
            type="button"
            className="flex-1 bg-[#0E1013]/55"
            aria-label={t("Toggle navigation menu")}
            onClick={() => setNavOpen(false)}
          />
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Unified Architectural Paper Top Bar */}
        <header className="sticky top-0 z-30 border-b border-[#DDD7CA] bg-[#EFECE5] text-[#14171D]">
          <div className="flex h-14 items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button
              type="button"
              className="inline-flex h-8 w-8 items-center justify-center rounded-[5px] border border-[#D4CEBF] bg-[#FAF8F4] text-[#14171D] hover:bg-[#E7E2D7] lg:hidden"
              aria-label={t("Toggle navigation menu")}
              aria-expanded={navOpen}
              onClick={() => setNavOpen((open) => !open)}
            >
              {navOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>

            <div className="flex min-w-0 items-center gap-1.5 text-[13px]">
              <span className="truncate font-normal text-[#7A756A]">
                {t(WORKSPACE_LABELS[workspace])}
              </span>
              <span className="text-[#B8B0A0]">/</span>
              <span className="truncate font-medium text-[#14171D]">
                {t(title)}
              </span>
            </div>

            <div className="ms-auto flex shrink-0 items-center gap-2">
              <div className="relative">
                <button
                  type="button"
                  className="inline-flex h-8 items-center gap-1.5 rounded-[5px] border border-[#DDD7CA] bg-[#FAF8F4] px-2.5 text-[12.5px] font-medium text-[#14171D] transition-colors hover:border-[#B9B1A1] disabled:opacity-60"
                  aria-haspopup="listbox"
                  aria-expanded={tenantMenuOpen}
                  aria-label={t("Active tenant company")}
                  onClick={() => setTenantMenuOpen((open) => !open)}
                  disabled={tenants.length === 0}
                >
                  <Building2 className="h-3.5 w-3.5 text-[#7A756A]" aria-hidden="true" />
                  <span className="max-w-[9rem] truncate">
                    {tenant ? (lang === "ar" && tenant.nameAr ? tenant.nameAr : tenant.name) : t("No company")}
                  </span>
                  {tenant ? (
                    <bdi dir="ltr" className="font-mono text-[11px] text-[#7A756A]">
                      {tenant.code}
                    </bdi>
                  ) : null}
                  {ownerEntry ? (
                    <span className="rounded-[4px] border border-[#DDD7CA] bg-[#ECE8DF] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#5B564D]">
                      {lang === "ar" ? "دخول مالك المنصة · قراءة فقط" : "Platform-owner access · read-only"}
                    </span>
                  ) : null}
                  <ChevronDown className="h-3.5 w-3.5 text-[#7A756A]" aria-hidden="true" />
                </button>
                {tenantMenuOpen && tenants.length > 0 ? (
                  <ul
                    role="listbox"
                    className="absolute end-0 z-40 m-0 mt-1.5 w-64 list-none overflow-hidden rounded-[6px] border border-[#C9C1B2] bg-[#FAF8F4] p-1 text-[#14171D] shadow-md"
                  >
                    {tenants.map((row) => (
                      <li key={row.id} role="option" aria-selected={row.id === tenantId} className="m-0 list-none p-0">
                        <button
                          type="button"
                          className={`flex w-full items-center justify-between gap-2 rounded-[5px] px-2.5 py-2 text-start text-[13px] transition-colors hover:bg-[#ECE8DF] ${
                            row.id === tenantId ? "bg-[#ECE8DF] font-semibold text-[#14171D]" : "text-[#3D424D]"
                          }`}
                          onClick={() => {
                            setTenantId(row.id)
                            setTenantMenuOpen(false)
                          }}
                        >
                          <span className="truncate">{lang === "ar" && row.nameAr ? row.nameAr : row.name}</span>
                          <bdi dir="ltr" className="font-mono text-[11px] text-[#7A756A]">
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
                className="inline-flex h-8 items-center rounded-[5px] px-2.5 text-[13px] font-medium text-[#14171D] transition-colors hover:bg-[#E5E0D5]"
                onClick={() => onLangChange(lang === "en" ? "ar" : "en")}
                aria-label={lang === "en" ? "العربية" : "English"}
              >
                <span>{lang === "en" ? "العربية" : "English"}</span>
              </button>
            </div>
          </div>

          {workspace !== "platform" && tenant ? (
            <div className="flex items-center gap-2 border-t border-[#DDD7CA] px-4 py-1.5 text-[11.5px] text-[#7A756A] sm:hidden">
              <Globe2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t("Active isolated tenant context")}</span>
              <bdi dir="ltr" className="font-mono">
                {tenant.code}
              </bdi>
            </div>
          ) : null}
        </header>

        <main
          className={
            fullBleed
              ? "w-full min-w-0 flex-1"
              : "mx-auto w-full min-w-0 max-w-[1380px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-7"
          }
        >
          {!hidePageHeading ? (
            <div className="mb-6 border-b border-[#DDD7CA] pb-4">
              <h1 className="text-[24px] font-semibold leading-[1.2] tracking-[-0.02em] text-[#14171D]">
                {t(title)}
              </h1>
              {subtitle ? <p className="mt-1 text-[13.5px] leading-[1.55] text-[#5B564D]">{t(subtitle)}</p> : null}
            </div>
          ) : null}
          {children(context)}
        </main>
      </div>

      <Link className="sr-only" href={WORKSPACE_FALLBACK}>
        {t("Company Home")}
      </Link>
    </div>
  )
}
