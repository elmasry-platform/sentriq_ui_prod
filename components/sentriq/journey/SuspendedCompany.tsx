"use client"

import Link from "next/link"

import { useJourneyLang } from "@/lib/sentriq/journey/i18n"
import { suspendedNoticeFor, suspendedWayOut, type TenantLike } from "@/lib/sentriq/journey/suspended"

/**
 * The workspace, closed on purpose.
 *
 * A member of a suspended company signs in normally and then lands here: the company's name and code, one line saying
 * what happened and who can undo it, and the way out. Nothing else of the workspace renders - no navigation, no data,
 * no empty tables that could be mistaken for "nothing to do today". The copy comes from the same words the API's
 * `company_suspended` envelope carries, so the screen and a stray call cannot tell the user two different stories.
 */
export function SuspendedCompany({
  tenant,
  platformEntry,
}: {
  tenant: TenantLike | null
  platformEntry?: boolean
}) {
  const lang = useJourneyLang()
  const notice = suspendedNoticeFor(tenant, lang) ?? suspendedNoticeFor({ status: "suspended" }, lang)!
  const wayOut = suspendedWayOut({ platform: platformEntry }, lang)

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F2EFE8] p-6" role="status">
      <div className="w-full max-w-xl rounded-[6px] border border-[#DDD7CA] bg-white p-6">
        <h1 className="text-[20px] font-semibold leading-[1.25] tracking-[-0.01em] text-[#14171D]">{notice.title}</h1>
        {tenant?.name || tenant?.code ? (
          // One LTR run, so an Arabic page keeps the company's own name and code in the order they are written
          // instead of the bidi algorithm swapping two Latin runs around the separator.
          <p className="mt-2 text-[13.5px] leading-[1.55] text-[#5B564D]">
            <bdi dir="ltr">
              {tenant?.name ?? null}
              {tenant?.name && tenant?.code ? " · " : null}
              {tenant?.code ? <span className="font-mono">{tenant.code}</span> : null}
            </bdi>
          </p>
        ) : null}
        <p className="mt-3 text-[13.5px] leading-[1.6] text-[#14171D]">{notice.reason}</p>
        <Link
          href={wayOut.href}
          className="mt-5 inline-flex h-9 items-center rounded-[5px] border border-[#DDD7CA] px-3 text-[13px] font-medium text-[#14171D] hover:bg-[#F2EFE8]"
        >
          {wayOut.label}
        </Link>
      </div>
    </div>
  )
}
