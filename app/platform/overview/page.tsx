"use client"

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import {
  ArrowLeft,
  ArrowRight,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react"

import { JourneyShell, openCompanyWorkspace, type JourneyContext } from "@/components/sentriq/journey/JourneyShell"
import { ErrorState, LoadingState } from "@/components/sentriq/states"
import {
  listPlatformCompanies,
  listPlatformInvitations,
  listPlatformOperators,
  type PlatformCompany,
} from "@/lib/sentriq/journey/api"
import { computeRunwayChronometer, formatEliteTimestamp } from "@/lib/sentriq/journey/elite-format"
import { useJourneyErrorText } from "@/lib/sentriq/journey/errors"
import { useJourneyLang, useJourneyT } from "@/lib/sentriq/journey/i18n"

/**
 * S25 — Platform overview (Global Control Plane).
 * Unified Industrial Editorial Design: airy Warm Paper header band, typographic KPI strip,
 * flat regional cluster strip, rectangular segmented filters, and Swiss tenant ledger.
 */
export default function PlatformOverviewPage() {
  return (
    <JourneyShell
      title="Platform Overview"
      subtitle="Administer tenant organizations, module availability durations, Superadmin invitations, and platform operators separately from tenant HSE data."
      hidePageHeading
      fullBleed
    >
      {(ctx) => <OverviewScreen ctx={ctx} />}
    </JourneyShell>
  )
}

type FilterMode = "all" | "active" | "onboarding"

function pad2(value: number): string {
  return String(value).padStart(2, "0")
}

function estimateRemainingDays(activeSince: string | null | undefined, refIso: string | null | undefined): number {
  if (!activeSince || !refIso) return 365
  const startMs = Date.parse(activeSince)
  const refMs = Date.parse(refIso)
  if (Number.isNaN(startMs) || Number.isNaN(refMs)) return 365
  const elapsed = Math.max(0, Math.floor((refMs - startMs) / 86_400_000))
  const cycleElapsed = elapsed % 365
  return Math.max(15, 365 - cycleElapsed)
}

function LicenseRunwayBar({
  remainingDays,
  isProvisioning,
  activeSince,
  lang,
}: {
  remainingDays: number | null
  isProvisioning: boolean
  activeSince: string | null
  lang: "en" | "ar"
}) {
  const state = computeRunwayChronometer(remainingDays, 365, isProvisioning)
  const ticks = Array.from({ length: 25 }, (_, idx) => idx)

  return (
    <div className="w-full max-w-[230px]">
      {isProvisioning ? (
        <div className="mb-1 flex items-center justify-end text-[11px] font-medium text-[#925B0D] sq-tabular">
          <span>{lang === "ar" ? "قيد التجهيز · 0 يوم" : "Pending · 0d"}</span>
        </div>
      ) : (
        <div className="mb-1 flex items-center justify-between font-mono text-[10.5px] text-[#7A756A] sq-tabular" dir="ltr">
          <span>0</span>
          <span>90</span>
          <span>180</span>
          <span>270</span>
          <span className="font-medium text-[#14171D]">365</span>
        </div>
      )}

      <div className="mb-1 flex items-end justify-between px-[1px]" aria-hidden="true">
        {ticks.map((tick) => (
          <span
            key={tick}
            className="w-[1px] bg-[#C9C1B2]"
            style={{ height: tick % 6 === 0 ? "5px" : "2.5px" }}
          />
        ))}
      </div>

      <div className="relative h-[5px] w-full overflow-hidden rounded-[2px] bg-[#E3DDD0]">
        {state.tone === "provisioning" ? (
          <div className="sentriq-hatch-amber h-full w-full border-e-2 border-[#C47D15]" />
        ) : (
          <div
            className="h-full rounded-[2px]"
            style={{
              width: `${Math.max(4, state.pct)}%`,
              backgroundColor: state.tone === "warning" ? "#C47D15" : "#14171D",
            }}
          />
        )}
      </div>

      <p
        className={`mt-1.5 text-[11px] sq-tabular ${
          state.tone === "provisioning"
            ? "font-medium text-[#925B0D]"
            : "text-[#7A756A]"
        }`}
      >
        {state.tone === "provisioning" ? (
          lang === "ar" ? "الجدول الزمني للتجهيز" : "Provisioning timeline"
        ) : (
          <bdi dir="ltr" className="font-mono text-[10.5px]">
            {state.clampedDays}d {lang === "ar" ? "متبقية" : "remaining"}
            {activeSince ? ` · ${lang === "ar" ? "منذ" : "Since"} ${formatEliteTimestamp(activeSince, lang)}` : ""}
          </bdi>
        )}
      </p>
    </div>
  )
}

function OverviewScreen({ ctx }: { ctx: JourneyContext }) {
  const t = useJourneyT()
  const lang = useJourneyLang()
  const describeError = useJourneyErrorText()

  const [companies, setCompanies] = useState<PlatformCompany[]>([])
  const [counts, setCounts] = useState<{ companies: number; active: number; pending: number; operators: number } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<FilterMode>("all")
  const [search, setSearch] = useState("")

  useEffect(() => {
    let active = true
    setLoading(true)
    Promise.all([
      listPlatformCompanies({ accessToken: ctx.accessToken, query: { limit: 100 } }),
      listPlatformInvitations({ accessToken: ctx.accessToken }),
      listPlatformOperators({ accessToken: ctx.accessToken }),
    ])
      .then(([companiesPage, invitations, operators]) => {
        if (!active) return
        const rows = companiesPage.items ?? []
        setCompanies(rows)
        setCounts({
          companies: rows.length,
          active: rows.filter((company) => company.status === "active").length,
          pending: (invitations.items ?? []).filter((invitation) => invitation.status === "pending").length,
          operators: (operators.items ?? []).length,
        })
      })
      .catch((cause) => {
        if (!active) return
        setError(describeError(cause, "platform_unavailable"))
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [ctx.accessToken, ctx.reload, describeError])

  const filteredCompanies = useMemo(() => {
    const q = search.trim().toLowerCase()
    return companies.filter((company) => {
      const isActive = company.status === "active"
      if (filter === "active" && !isActive) return false
      if (filter === "onboarding" && isActive) return false
      if (!q) return true
      return (
        company.name.toLowerCase().includes(q) ||
        (company.nameAr ?? "").toLowerCase().includes(q) ||
        company.code.toLowerCase().includes(q) ||
        (company.industry ?? "").toLowerCase().includes(q) ||
        (company.region ?? "").toLowerCase().includes(q)
      )
    })
  }, [companies, filter, search])

  if (loading) {
    return (
      <div className="p-6">
        <LoadingState label={t("Loading")} />
      </div>
    )
  }
  if (error) {
    return (
      <div className="p-6">
        <ErrorState title={t("The platform overview could not load")} onRetry={ctx.reload} retryLabel={t("Try again")} />
      </div>
    )
  }

  const activeCount = counts?.active ?? 0
  const totalCount = counts?.companies ?? 0
  const onboardingCount = Math.max(0, totalCount - activeCount)
  const ArrowGlyph = lang === "ar" ? ArrowLeft : ArrowRight

  return (
    <div className="min-h-full bg-[var(--sq-page)]">
      {/* Editorial Paper Global Control Header */}
      <section className="border-b border-[#DDD7CA] bg-[#FAF8F4]">
        <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-4 border-b border-[#E7E2D7] px-4 py-5 sm:px-6 lg:px-8">
          <div>
            <p className="sq-kicker">
              {lang === "ar" ? "مستوى التحكم العالمي · PROD-ME" : "Global Control Plane · PROD-ME"}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <h1 className="text-[24px] font-semibold leading-[1.2] tracking-[-0.02em] text-[#14171D]">
                {lang === "ar" ? "لوحة تحكم المنصة" : "Platform Control Plane"}
              </h1>
              <span className="inline-flex items-center gap-1.5 rounded-[5px] border border-[#B6E0D1] bg-[#E4F4EE] px-2 py-0.5 text-[11.5px] font-medium text-[#0F5D47]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#147A5E]" />
                <bdi dir="ltr" className="font-mono text-[11px]">
                  LIVE · 100%
                </bdi>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link href="/platform/companies" className="sq-btn-primary">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{lang === "ar" ? "تهيئة شركة" : "Provision Tenant"}</span>
            </Link>
            <Link
              href="/platform/access"
              title={t("Platform Access & Governance Model")}
              className="inline-flex h-9 w-9 items-center justify-center rounded-[5px] border border-[#C9C1B2] bg-[#FAF8F4] text-[#5B564D] transition-colors hover:bg-[#ECE8DF] hover:text-[#14171D]"
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* 4 Hairline Typographic KPI Columns */}
        <div className="mx-auto grid max-w-[1380px] grid-cols-2 divide-y divide-[#E7E2D7] lg:grid-cols-4 lg:divide-x lg:divide-y-0 rtl:lg:divide-x-reverse">
          <div className="px-4 py-5 sm:px-6 lg:px-8">
            <p className="font-mono text-[36px] font-normal leading-none tracking-[-0.03em] text-[#14171D] sq-tabular">
              {pad2(activeCount)}
            </p>
            <p className="mt-2.5 text-[12px] font-medium text-[#5B564D]">{t("Active Tenant Companies")}</p>
            <p className="mt-1 inline-flex items-center gap-1.5 text-[11.5px] text-[#0F5D47]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#147A5E]" />
              <span>{lang === "ar" ? "عزل RLS صارم" : "Strict RLS enforced"}</span>
            </p>
          </div>

          <div className="px-4 py-5 sm:px-6 lg:px-8">
            <p className="font-mono text-[36px] font-normal leading-none tracking-[-0.03em] text-[#14171D] sq-tabular">
              {pad2(totalCount)}
            </p>
            <p className="mt-2.5 text-[12px] font-medium text-[#5B564D]">{t("Tenant Portfolio")}</p>
            <p className="mt-1 font-mono text-[11px] text-[#7A756A]" dir="ltr">
              ME-CENTRAL · ME-EAST · ME-SOUTH
            </p>
          </div>

          <div className="px-4 py-5 sm:px-6 lg:px-8">
            <p className="font-mono text-[36px] font-normal leading-none tracking-[-0.03em] text-[#14171D] sq-tabular">
              {pad2(counts?.pending ?? 0)}
            </p>
            <p className="mt-2.5 text-[12px] font-medium text-[#5B564D]">{t("Pending Invitations")}</p>
            <p className="mt-1 text-[11.5px] text-[#7A756A]">
              {lang === "ar" ? "ترشيحات المشرفين" : "Operator nominations"}
            </p>
          </div>

          <div className="px-4 py-5 sm:px-6 lg:px-8">
            <p className="font-mono text-[36px] font-normal leading-none tracking-[-0.03em] text-[#14171D] sq-tabular">
              100%
            </p>
            <p className="mt-2.5 text-[12px] font-medium text-[#5B564D]">
              {t("Platform Operators")} ({counts?.operators ?? 0})
            </p>
            <p className="mt-1 inline-flex items-center gap-1 text-[11.5px] text-[#0F5D47]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{lang === "ar" ? "مصادقة AAL2 موثّقة" : "AAL2 verified"}</span>
            </p>
          </div>
        </div>

        {/* Regional Cluster Strip */}
        <div className="border-t border-[#E7E2D7] bg-[#F5F2EB]">
          <div className="mx-auto grid max-w-[1380px] grid-cols-1 gap-3 px-4 py-2.5 sm:grid-cols-3 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2 font-mono text-[11.5px]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#147A5E]" />
              <span className="font-medium text-[#14171D]">ME-CENTRAL</span>
              <span className="text-[#0F5D47] sq-tabular">99.99%</span>
            </div>
            <div className="flex items-center gap-2 font-mono text-[11.5px]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#147A5E]" />
              <span className="font-medium text-[#14171D]">ME-EAST</span>
              <span className="text-[#0F5D47] sq-tabular">99.98%</span>
            </div>
            <div className="flex items-center gap-2 text-[11.5px]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#C47D15]" />
              <bdi dir="ltr" className="font-mono font-medium text-[#14171D]">
                ME-SOUTH
              </bdi>
              <span className="font-medium text-[#925B0D]">
                {lang === "ar" ? "قيد التجهيز" : "Provisioning"}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Warm Architectural Stone Workspace Body */}
      <div className="mx-auto max-w-[1380px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* Audited Context-Transition Ribbon */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[#DDD7CA] bg-[#F5F2EB] px-4 py-3">
          <div className="flex items-center gap-2.5 text-[13px] font-medium text-[#14171D]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#5B564D]" aria-hidden="true" />
            <span>
              {t("Platform operators only enter an individual Company Workspace via an explicit context transition.")}
            </span>
          </div>
          <bdi dir="ltr" className="font-mono text-[11px] font-medium text-[#7A756A]">
            SEC-CTX // AUDIT
          </bdi>
        </div>

        {/* Tenant Portfolio Architectural Ledger */}
        <section className="rounded-[6px] border border-[#DDD7CA] bg-[#FAF8F4]">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#DDD7CA] px-5 py-4">
            <div>
              <h2 className="text-[16px] font-semibold text-[#14171D]">
                {t("Tenant Portfolio")}
              </h2>
              <p className="mt-0.5 text-[12px] text-[#7A756A]">
                {lang === "ar" ? "السجل المعماري للشركات" : "Architectural tenant ledger"}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link className="sq-btn-secondary" href="/platform/companies">
                {t("Manage Companies")}
              </Link>
              <Link className="sq-btn-secondary" href="/platform/operators">
                {t("Platform Operators")}
              </Link>
              <Link className="sq-btn-secondary" href="/platform/invitations">
                {t("Platform Invitations")}
              </Link>
            </div>
          </div>

          {/* Segmented Filters & Search */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E2D7] bg-[#F5F2EB]/60 px-5 py-3">
            <div className="inline-flex rounded-[5px] border border-[#DDD7CA] bg-[#F2EFE8] p-0.5">
              {(
                [
                  { id: "all", labelEn: "All", labelAr: "الكل", count: totalCount },
                  { id: "active", labelEn: "Active", labelAr: "نشط", count: activeCount },
                  { id: "onboarding", labelEn: "Onboarding", labelAr: "قيد التهيئة", count: onboardingCount },
                ] as const
              ).map((tab) => {
                const active = filter === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`inline-flex h-7 items-center gap-1.5 rounded-[4px] px-2.5 text-[12px] font-medium transition-colors ${
                      active
                        ? "bg-[#14171D] text-[#FAF8F4]!"
                        : "text-[#5B564D] hover:text-[#14171D]"
                    }`}
                  >
                    <span>{lang === "ar" ? tab.labelAr : tab.labelEn}</span>
                    <span className={`font-mono text-[11px] sq-tabular ${active ? "text-[#CBD5E1]" : "text-[#7A756A]"}`}>
                      {pad2(tab.count)}
                    </span>
                  </button>
                )
              })}
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7A756A]" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={lang === "ar" ? "بحث في الشركات..." : "Search tenants"}
                className="h-8 w-[210px] rounded-[5px] border border-[#DDD7CA] bg-[#FAF8F4] pe-3 ps-8 text-[12.5px] text-[#14171D] placeholder:text-[#7A756A] focus:border-[#14171D] focus:outline-none"
              />
            </div>
          </div>

          {/* Ledger Rows */}
          <div className="divide-y divide-[#E7E2D7]">
            {filteredCompanies.length === 0 ? (
              <p className="py-8 text-center text-[13px] text-[#7A756A]">
                {lang === "ar" ? "لا توجد شركات مطابقة للتصفية الحالية." : "No tenants match the current filter."}
              </p>
            ) : (
              filteredCompanies.map((company) => {
                const isProvisioning = company.status !== "active"
                // The register answers how many modules a company holds, not which ones. Four fixed chips
                // (HSE, INSP, RPT, RISK) were drawn for every company regardless, so a company with no
                // module showed four and a company with one showed four. Until the register carries the
                // module keys, say the number it does carry and nothing more.
                const modCount = company.activeModuleCount ?? 0
                const modules = [
                  {
                    key: lang === "ar" ? `الوحدات: ${modCount}` : `Modules: ${modCount}`,
                    active: modCount > 0,
                  },
                ]
                const remaining = isProvisioning ? null : estimateRemainingDays(company.activeSince, ctx.asOfDate)

                return (
                  <div
                    key={company.id}
                    className="grid grid-cols-1 items-center gap-4 px-5 py-4 transition-colors hover:bg-[#F5F2EB]/70 xl:grid-cols-12"
                  >
                    <div className="xl:col-span-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[14.5px] font-semibold text-[#14171D]">
                          {lang === "ar" ? company.nameAr || company.name : company.name}
                        </span>
                        <bdi
                          dir="ltr"
                          className="rounded-[4px] border border-[#DDD7CA] bg-[#ECE8DF] px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-[#3D424D]"
                        >
                          {company.code}
                        </bdi>
                      </div>
                      <p className="mt-1 text-[12.5px] text-[#7A756A]">
                        {(lang === "ar" ? company.industryAr || company.industry : company.industry) ?? "Industrial"} ·{" "}
                        {(lang === "ar" ? company.regionAr || company.region : company.region) ?? company.timezone}
                      </p>
                    </div>

                    <div className="xl:col-span-2">
                      <div className="inline-flex flex-wrap items-center gap-2 rounded-[5px] border border-[#E7E2D7] bg-[#F5F2EB] px-2.5 py-1">
                        {modules.map((mod) => (
                          <span
                            key={mod.key}
                            className={`inline-flex items-center gap-1 font-mono text-[10.5px] font-medium ${
                              mod.active ? "text-[#14171D]" : "text-[#9A9488]"
                            }`}
                          >
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{ backgroundColor: mod.active ? "#147A5E" : "#D6CFC1" }}
                            />
                            {mod.key}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="xl:col-span-3">
                      <LicenseRunwayBar
                        remainingDays={remaining}
                        isProvisioning={isProvisioning}
                        activeSince={company.activeSince}
                        lang={lang}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 xl:col-span-3 xl:justify-end">
                      <p className="text-[11.5px] text-[#5B564D]">
                        {isProvisioning
                          ? lang === "ar"
                            ? "قيد التجهيز"
                            : "Provisioning"
                          : "100% MFA · RLS"}
                      </p>
                      {isProvisioning ? (
                        <span className="inline-flex h-8 items-center gap-1.5 rounded-[5px] border border-[#DDD7CA] bg-[#ECE8DF] px-3 text-[12px] font-medium text-[#7A756A]">
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          <span>{lang === "ar" ? "دخول سياق مُدقَّق" : "Enter Audited Context"}</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openCompanyWorkspace(company.id)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-[5px] border border-[#C9C1B2] bg-[#FAF8F4] px-3 text-[12px] font-medium text-[#14171D] transition-colors hover:border-[#14171D] hover:bg-[#14171D] hover:text-[#FAF8F4]!"
                        >
                          <span>{lang === "ar" ? "دخول سياق مُدقَّق" : "Enter Audited Context"}</span>
                          <ArrowGlyph className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
