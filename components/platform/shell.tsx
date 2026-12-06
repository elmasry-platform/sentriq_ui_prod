"use client"

import { SignOutNote } from "./signout-note"
import Link from "next/link"
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import {
  MailPlus, Building2, ChevronDown, ChevronLeft, ChevronRight, ClipboardCheck, LogOut, Menu, ShieldCheck, UsersRound, X, KeyRound,
  PackageCheck, Languages, ClipboardList, AlertTriangle, ListChecks, Gauge, Table2, type LucideIcon,
} from "lucide-react"
import { usePortalSession } from "@/lib/portal/session"
import { ApiError, select } from "@/lib/portal/api"
import { resolveIdentity, canOpenArea, operatorAreaRole, type PortalIdentity, type PortalRole } from "@/lib/portal/identity"
import { LoadingState, ErrorState, PermissionDenied } from "@/components/sentriq/states"
import { MfaGate } from "@/components/portal/mfa-gate"
import { mfaRequired } from "@/lib/portal/mfa"
import { PortalLangProvider, t, useStoredPortalLang, type CopyKey, type PortalLang, friendlyErrorLang } from "@/lib/portal/i18n"
import { trapTarget } from "@/lib/ui/modal-keys"

export const ROLE_KEY: Record<PortalRole, CopyKey> = {
  owner: "role.owner",
  subowner: "role.subowner",
  superadmin: "role.superadmin",
  admin: "role.admin",
  employee: "role.employee",
}

type NavItem = { labelKey: CopyKey; href: string; icon: LucideIcon }

const platformNav: Record<PortalRole, NavItem[]> = {
  owner: [
    { labelKey: "nav.companies", href: "/portal/owner", icon: Building2 },
    { labelKey: "nav.access", href: "/portal/owner/access", icon: KeyRound },
    { labelKey: "nav.invitations", href: "/portal/owner/invitations", icon: MailPlus },
    { labelKey: "nav.operators", href: "/portal/owner/operators", icon: UsersRound },
  ],
  subowner: [
    { labelKey: "nav.companies", href: "/portal/subowner", icon: Building2 },
    { labelKey: "nav.access", href: "/portal/subowner/access", icon: KeyRound },
    { labelKey: "nav.invitations", href: "/portal/subowner/invitations", icon: MailPlus },
  ],
  superadmin: [
    { labelKey: "nav.people", href: "/portal/superadmin", icon: UsersRound },
    { labelKey: "nav.access", href: "/portal/superadmin/access", icon: KeyRound },
    { labelKey: "nav.invitations", href: "/portal/superadmin/invitations", icon: MailPlus },
    { labelKey: "nav.entitlements", href: "/portal/superadmin/entitlements", icon: PackageCheck },
    { labelKey: "nav.dashboard", href: "/portal/dashboard", icon: Gauge },
    { labelKey: "nav.forms", href: "/portal/forms", icon: ClipboardList },
    { labelKey: "nav.inspections", href: "/portal/inspections", icon: ClipboardCheck },
    { labelKey: "nav.findings", href: "/portal/findings", icon: AlertTriangle },
    { labelKey: "nav.actions", href: "/portal/actions", icon: ListChecks },
    { labelKey: "nav.reports", href: "/portal/reports", icon: Table2 },

  ],
  admin: [
    { labelKey: "nav.team", href: "/portal/admin", icon: UsersRound },
    { labelKey: "nav.dashboard", href: "/portal/dashboard", icon: Gauge },
    { labelKey: "nav.forms", href: "/portal/forms", icon: ClipboardList },
    { labelKey: "nav.inspections", href: "/portal/inspections", icon: ClipboardCheck },
    { labelKey: "nav.findings", href: "/portal/findings", icon: AlertTriangle },
    { labelKey: "nav.actions", href: "/portal/actions", icon: ListChecks },
    { labelKey: "nav.reports", href: "/portal/reports", icon: Table2 },

  ],
  employee: [
    { labelKey: "nav.myAccess", href: "/portal/employee", icon: KeyRound },
    { labelKey: "nav.dashboard", href: "/portal/dashboard", icon: Gauge },
    { labelKey: "nav.forms", href: "/portal/forms", icon: ClipboardList },
    { labelKey: "nav.inspections", href: "/portal/inspections", icon: ClipboardCheck },
    { labelKey: "nav.findings", href: "/portal/findings", icon: AlertTriangle },
    { labelKey: "nav.actions", href: "/portal/actions", icon: ListChecks },
    { labelKey: "nav.reports", href: "/portal/reports", icon: Table2 },

  ],
}

let activeWorkspaceChoice: string | null = null

function initials(email: string) {
  const base = email.split("@")[0].replace(/[^a-zA-Z]/g, " ").trim().split(/\s+/)
  const letters = base.map((part) => part.charAt(0).toUpperCase()).join("")
  return letters.slice(0, 2) || "U"
}

/**
 * The platform area rendered inside the SENTRIQ product shell:
 * same sidebar, topbar, panels and tables as the workspace, but
 * authenticated for real and shaped by the caller's actual role.
 */
export function PlatformShell(props: {
  expect: PortalRole | PortalRole[]
  route: string
  titleKey: CopyKey
  subtitleKey?: CopyKey
  children: (ctx: { session: { accessToken: string; userId: string; email: string }; identity: PortalIdentity; reload: () => void }) => ReactNode
}) {
  const [lang, changeLang] = useStoredPortalLang()
  return (
    <PortalLangProvider value={lang}>
      <PlatformShellInner {...props} lang={lang} onLangChange={changeLang} />
    </PortalLangProvider>
  )
}

function PlatformShellInner({
  expect,
  route,
  titleKey,
  subtitleKey,
  children,
  lang,
  onLangChange,
}: {
  expect: PortalRole | PortalRole[]
  route: string
  titleKey: CopyKey
  subtitleKey?: CopyKey
  children: (ctx: { session: { accessToken: string; userId: string; email: string }; identity: PortalIdentity; reload: () => void }) => ReactNode
  lang: PortalLang
  onLangChange: (next: PortalLang) => void
}) {
  const rtl = lang === "ar"
  const tt = (key: CopyKey, vars?: Record<string, string | number>) => t(lang, key, vars)
  const title = tt(titleKey)
  const subtitle = subtitleKey ? tt(subtitleKey) : undefined
  const { session, loading, signOut } = usePortalSession()
  const [identity, setIdentity] = useState<PortalIdentity | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [resolving, setResolving] = useState(false)
  const [tick, setTick] = useState(0)
  const [selectedWorkspace, setSelectedWorkspace] = useState<string | null>(() => {
    if (typeof window !== "undefined") {
      const fromUrl = new URLSearchParams(window.location.search).get("workspace")
      if (fromUrl) {
        activeWorkspaceChoice = fromUrl
        return fromUrl
      }
    }
    return activeWorkspaceChoice
  })
  const [mfaPassed, setMfaPassed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [signOutState, setSignOutState] = useState<"idle" | "busy" | "failed" | "offline">("idle")
  const [collapsed, setCollapsed] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const profileRef = useRef<HTMLDivElement>(null)
  const profilePanelRef = useRef<HTMLDivElement>(null)
  const profileButtonRef = useRef<HTMLButtonElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const sidebarRef = useRef<HTMLElement>(null)
  const closeNavRef = useRef<HTMLButtonElement>(null)
  const wasMobileOpenRef = useRef(false)

  const tokenRef = useRef(session?.accessToken ?? "")
  tokenRef.current = session?.accessToken ?? ""
  const resolvedKeyRef = useRef<string | null>(null)

  const reload = useCallback(() => setTick((n) => n + 1), [])

  useEffect(() => {
    document.title = `${title} · SENTRIQ`
  }, [title])

  const [workspaceNames, setWorkspaceNames] = useState<Record<string, string>>({})
  const tenantKey = identity && identity.role !== "owner" && identity.role !== "subowner" ? identity.tenantIds.join(",") : ""
  const nameToken = session?.accessToken
  useEffect(() => {
    if (!tenantKey || !nameToken) { setWorkspaceNames({}); return }
    let active = true
    select<{ workspaceId: string; name?: string }[]>("v_workspaces", {
      workspaceId: `in.(${tenantKey})`,
      select: "workspaceId,name",
    }, nameToken)
      .then((rows) => {
        if (!active) return
        const next: Record<string, string> = {}
        for (const r of rows ?? []) {
          if (r.workspaceId && r.name) next[r.workspaceId] = r.name
        }
        setWorkspaceNames(next)
      })
      .catch(() => {})
    return () => { active = false }
  }, [tenantKey, nameToken])

  const userId = session?.userId ?? null
  const preferredWorkspace = selectedWorkspace ?? activeWorkspaceChoice ?? undefined

  useEffect(() => {
    if (loading) return
    if (!userId) {
      resolvedKeyRef.current = null
      setIdentity(null)
      window.location.assign("/portal/login")
      return
    }
    const nextKey = `${userId}:${preferredWorkspace ?? ""}:${tick}`
    if (resolvedKeyRef.current === nextKey) return
    let active = true
    if (!identity || resolvedKeyRef.current !== nextKey) setResolving(true)
    setError(null)
    resolveIdentity(tokenRef.current, userId, preferredWorkspace)
      .then((id) => {
        if (!active) return
        resolvedKeyRef.current = nextKey
        if (id.tenantId) activeWorkspaceChoice = id.tenantId
        setIdentity(id)
      })
      .catch((e) => {
        if (!active) return
        if ((e instanceof ApiError && e.status === 401) || (e instanceof Error && e.message === "request_failed_401")) {
          window.location.assign("/portal/login")
          return
        }
        setError(e instanceof Error ? e.message : "identity_resolution_failed")
      })
      .finally(() => { if (active) setResolving(false) })
    return () => { active = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, loading, preferredWorkspace, tick])

  useEffect(() => {
    if (!profileOpen) return
    const first = profilePanelRef.current?.querySelector<HTMLElement>('button:not([disabled]),a[href],select:not([disabled])')
    first?.focus()
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { setProfileOpen(false); profileButtonRef.current?.focus() } }
    const onDown = (event: MouseEvent) => { if (!profileRef.current?.contains(event.target as Node)) setProfileOpen(false) }
    document.addEventListener("keydown", onKey); document.addEventListener("mousedown", onDown)
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onDown) }
  }, [profileOpen])

  useEffect(() => {
    if (wasMobileOpenRef.current && !mobileOpen) {
      menuButtonRef.current?.focus()
    }
    if (!mobileOpen) {
      wasMobileOpenRef.current = mobileOpen
      return
    }
    closeNavRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false)
        return
      }
      if (event.key !== "Tab" || !sidebarRef.current) return
      const focusable = 'a[href],button:not([disabled]),select:not([disabled]),input:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'
      const items = Array.from(sidebarRef.current.querySelectorAll<HTMLElement>(focusable))
        .filter((el) => el.offsetParent !== null)
      const target = trapTarget(items.length, items.indexOf(document.activeElement as HTMLElement), event.shiftKey)
      if (target !== null) {
        event.preventDefault()
        items[target].focus()
      }
    }
    document.addEventListener("keydown", onKey)
    wasMobileOpenRef.current = mobileOpen
    return () => document.removeEventListener("keydown", onKey)
  }, [mobileOpen])

  useEffect(() => { setMobileOpen(false); setProfileOpen(false) }, [route])

  const handleSignOut = useCallback(async () => {
    setSignOutState("busy")
    try {
      await signOut()
    } catch (err) {
      console.error("sign out failed", err)
      setSignOutState("failed")
      return
    }
    activeWorkspaceChoice = null
    resolvedKeyRef.current = null
    window.location.assign("/portal/login")
  }, [signOut])
  const signOutAnyway = useCallback(async () => {
    try { await signOut({ anyway: true }) } catch (err) { console.error("sign out anyway failed", err); setSignOutState("offline"); return }
    activeWorkspaceChoice = null
    resolvedKeyRef.current = null
    window.location.assign("/portal/login")
  }, [signOut])

  if (loading || !session) {
    return <main className="platform-boot"><LoadingState label={tt("shell.boot.session")} /></main>
  }
  if (resolving || !identity) {
    return error
      ? (
        <main className="platform-boot">
          <ErrorState title={friendlyErrorLang(lang, error)} onRetry={reload} retryLabel={tt("shell.retry")} />
          <div className="platform-boot-signout">
            <Link className="button-outline" href="/portal/login">{tt("shell.signInAgain")}</Link>
          </div>
        </main>
      )
      : <main className="platform-boot"><LoadingState label={tt("shell.boot.identity")} /></main>
  }
  const operatorArea = operatorAreaRole(identity)
  // Operator two-step verification. Off unless NEXT_PUBLIC_OPERATOR_MFA is "on".
  if (mfaRequired(operatorArea ?? identity.role, process.env.NEXT_PUBLIC_OPERATOR_MFA) && !mfaPassed) {
    return <MfaGate lang={lang} onPassed={() => setMfaPassed(true)} onSignOut={handleSignOut} />
  }
  if (!canOpenArea(identity, expect)) {
    return (
      <main className="platform-boot">
        <PermissionDenied
          title={tt("shell.wrongRole.title")}
          reason={tt("shell.wrongRole.reason", { role: tt(ROLE_KEY[identity.role]) })}
          backHref="/portal"
          backLabel={tt("shell.wrongRole.back")}
        />
        <div className="platform-boot-signout"><button type="button" className="button-outline" onClick={handleSignOut}><LogOut size={14} aria-hidden="true" /> {tt("shell.signout")}</button>{signOutState !== "idle" && <SignOutNote state={signOutState} lang={lang} onAnyway={signOutAnyway} />}</div>
      </main>
    )
  }

  // A person who is both a platform operator and a company member gets the company nav plus a way back to the platform area.
  const platformItems = operatorArea && operatorArea !== identity.role
    ? [...platformNav[identity.role], { labelKey: "nav.platform" as CopyKey, href: `/portal/${operatorArea}`, icon: ShieldCheck }]
    : platformNav[identity.role]
  const noCompany = identity.role === "employee" && !identity.tenantId && identity.membershipStatus === "none"
  const companyName = identity.tenantId ? (workspaceNames[identity.tenantId] ?? null) : null
  const areaLabel = identity.role === "owner" || identity.role === "subowner" ? tt("shell.platform") : (companyName ?? tt("shell.company"))
  const suspendedSelf = identity.role === "employee" && identity.membershipStatus === "suspended"
  const displayLabel = suspendedSelf ? tt("role.suspended") : noCompany ? tt("role.none") : tt(ROLE_KEY[identity.role])
  const searchParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null
  const companyParam = (identity.role === "owner" || identity.role === "subowner") ? searchParams?.get("company") : null
  const multiCompany = !!(identity.memberships && identity.memberships.length > 1)
  const navLink = (item: NavItem) => {
    const longer = platformItems.some((o) => o.href.length > item.href.length && o.href.startsWith(`${item.href}/`) && (route === o.href || route.startsWith(`${o.href}/`)))
    const active = !longer && (route === item.href || route.startsWith(`${item.href}/`))
    const label = tt(item.labelKey)
    const href = companyParam
      ? `${item.href}?company=${encodeURIComponent(companyParam)}`
      : multiCompany && identity.tenantId
        ? `${item.href}?workspace=${encodeURIComponent(identity.tenantId)}`
        : item.href
    return (
      <Link key={item.href} href={href} onClick={() => setMobileOpen(false)}
        className={`nav-link${active ? " nav-link-active" : ""}`}
        aria-current={active ? "page" : undefined}
        title={label} aria-label={label}>
        <item.icon size={18} strokeWidth={1.8} aria-hidden="true" /><span className="nav-link-text">{label}</span>
      </Link>
    )
  }

  const switchCompany = (nextTenant: string) => {
    if (!nextTenant || nextTenant === identity.tenantId) return
    const nextMembership = identity.memberships?.find((m) => m.tenantId === nextTenant)
    const nextRole = nextMembership?.role
    const allowedRoles = ([] as PortalRole[]).concat(expect)
    activeWorkspaceChoice = nextTenant
    if (nextRole && !allowedRoles.includes(nextRole)) {
      window.location.assign(`/portal/${nextRole}?workspace=${encodeURIComponent(nextTenant)}`)
      return
    }
    if (window.location.pathname.startsWith("/portal/")) {
      const params = new URLSearchParams(window.location.search)
      params.delete("id")
      params.delete("member")
      params.set("workspace", nextTenant)
      const qs = params.toString()
      window.history.replaceState(null, "", `${window.location.pathname}${qs ? `?${qs}` : ""}`)
    }
    setSelectedWorkspace(nextTenant)
    setTick((n) => n + 1)
  }

  return (
    <div className={`app-shell sq-shell${rtl ? " is-rtl" : ""}`} dir={rtl ? "rtl" : "ltr"}>
      <a className="skip-link" href="#main-content">{tt("shell.skip")}</a>
      {mobileOpen && <button type="button" className="mobile-scrim" aria-label={tt("shell.closeNav")} onClick={() => setMobileOpen(false)} />}
      <aside
        ref={sidebarRef}
        id="primary-navigation"
        className={`sidebar${collapsed ? " sidebar-collapsed" : ""}${mobileOpen ? " sidebar-mobile-open" : ""}`}
        {...(mobileOpen ? { role: "dialog", "aria-modal": true, "aria-label": areaLabel } : {})}
      >
        <Link className="brand" href="/portal" aria-label={tt("shell.homeAria")}>
          <span className="brand-mark" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none"><path d="M23.5 6.5H13.2a6.7 6.7 0 0 0 0 13.4h5.6a6.7 6.7 0 0 1 0 13.4H8.5" transform="translate(0 -3.9)" stroke="currentColor" strokeWidth="2.1" strokeLinecap="square" /><circle cx="24" cy="4.8" r="2.1" fill="#D46A43" /></svg></span>
          {!collapsed && <span className="brand-name">SENTRIQ<span className="brand-period">.</span></span>}
        </Link>
        {mobileOpen && <button ref={closeNavRef} type="button" className="sidebar-close" aria-label={tt("shell.closeNav")} onClick={() => setMobileOpen(false)}><X size={19} aria-hidden="true" /></button>}
        {!collapsed && <div className="workspace-label" title={`${areaLabel} · ${displayLabel}`}><bdi>{areaLabel.toUpperCase()}</bdi> · {displayLabel.toUpperCase()}</div>}
        {!collapsed && multiCompany && (
          <label className="workspace-select-wrap" title={tt("shell.companySwitcher")}>
            <span className="workspace-icon" aria-hidden="true"><Building2 size={17} /></span>
            <select
              aria-label={tt("shell.companySwitcher")}
              value={identity.tenantId ?? ""}
              onChange={(e) => switchCompany(e.target.value)}
            >
              {identity.memberships!.map((m) => (
                <option key={m.tenantId} value={m.tenantId}>
                  {`\u2068${workspaceNames[m.tenantId] ?? m.tenantId}\u2069`}
                </option>
              ))}
            </select>
            <ChevronDown className="select-chevron" size={14} aria-hidden="true" />
          </label>
        )}
        <nav className="side-nav side-nav-admin" aria-label={areaLabel}>
          {platformItems.map((item) => navLink(item))}
        </nav>
        <div className="sidebar-bottom sq-sidebar-bottom">
          {!collapsed && <div className="sidebar-version"><span>{tt("shell.platformTag")}</span><span>{tt("shell.live")}</span></div>}
        </div>
        <button type="button" className="collapse-button" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? tt("shell.expand") : tt("shell.collapse")} title={collapsed ? tt("shell.expand") : tt("shell.collapse")}>
          {collapsed
            ? (rtl ? <ChevronLeft size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />)
            : (rtl ? <ChevronRight size={16} aria-hidden="true" /> : <ChevronLeft size={16} aria-hidden="true" />)}
        </button>
      </aside>
      <div className="main-column" inert={mobileOpen}>
        <header className="topbar">
          <button ref={menuButtonRef} type="button" className="mobile-menu-button" aria-label={tt("shell.openNav")} aria-expanded={mobileOpen} aria-controls="primary-navigation" onClick={() => setMobileOpen(true)}><Menu size={20} aria-hidden="true" /></button>
          <div className="breadcrumbs"><span><bdi>{areaLabel}</bdi></span>{rtl ? <ChevronLeft size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}<strong>{title}</strong></div>
          <div className="topbar-actions platform-topbar-actions">
            <button type="button" className="language-button" onClick={() => onLangChange(rtl ? "en" : "ar")} aria-label={tt("lang.switchAria")}><Languages size={16} aria-hidden="true" /><span lang={rtl ? "en" : "ar"}>{tt("lang.toggle")}</span></button>
            <span className="status-pill platform-role-pill"><ShieldCheck size={13} aria-hidden="true" />{displayLabel}</span>
            <div className="topbar-divider profile-divider" />
            <div className="avatar-menu" ref={profileRef} onBlur={(e) => { if (!profileRef.current?.contains(e.relatedTarget as Node | null)) setProfileOpen(false) }}>
              <button type="button" ref={profileButtonRef} className="avatar avatar-menu-trigger" aria-haspopup="dialog" aria-expanded={profileOpen} aria-controls="avatar-menu-panel" aria-label={tt("shell.account")} title={session.email} onClick={() => setProfileOpen(!profileOpen)}>{initials(session.email)}</button>
              {profileOpen && <div ref={profilePanelRef} id="avatar-menu-panel" className="avatar-menu-panel" role="dialog" aria-label={tt("shell.account")}>
                <div className="avatar-menu-head"><span className="avatar" aria-hidden="true">{initials(session.email)}</span><div><strong><bdi dir="ltr">{session.email}</bdi></strong><small>{displayLabel}</small></div></div>
                <button type="button" className="button-outline avatar-menu-lang" onClick={() => onLangChange(rtl ? "en" : "ar")} aria-label={tt("lang.switchAria")}>
                  <Languages size={14} aria-hidden="true" /><span lang={rtl ? "en" : "ar"}>{tt("lang.toggle")}</span>
                </button>
                <button type="button" className="button-outline platform-signout" onClick={handleSignOut}><LogOut size={14} aria-hidden="true" /> {tt("shell.signout")}</button>{signOutState !== "idle" && <SignOutNote state={signOutState} lang={lang} onAnyway={signOutAnyway} />}
              </div>}
            </div>
          </div>
        </header>
        <main className="main-content page-body" id="main-content" tabIndex={-1} key={identity.tenantId ?? identity.role}>
          <div className="page-heading-row">
            <div>
              <p className="eyebrow">SENTRIQ <bdi>{areaLabel.toUpperCase()}</bdi></p>
              <h1>{title}</h1>
              {subtitle ? <p className="page-subtitle">{subtitle}</p> : null}
            </div>
          </div>
          {suspendedSelf ? <div className="panel platform-panel" role="status"><h2>{tt("shell.suspended.title")}</h2><p className="platform-muted">{tt("shell.suspended.body")}</p></div> : children({ session, identity, reload })}
        </main>
      </div>
    </div>
  )
}
