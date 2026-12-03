"use client"

import NextLink from "next/link"
import { createContext, useContext, type ComponentProps } from "react"

/** Route base of the screens: "/app" (real) or "/demo" (sample data). Screens link with "/app/..." and this swaps the base, so /demo never links into /app. */
export const RouteBaseContext = createContext<"/app" | "/demo">("/app")
export const rebase = (href: string, base: string): string => (base === "/demo" && (href === "/app" || href.startsWith("/app/") || href.startsWith("/app?") || href.startsWith("/app#")) ? "/demo" + href.slice(4) : href)

export default function Link({ href, ...rest }: ComponentProps<typeof NextLink>) {
  const base = useContext(RouteBaseContext)
  return <NextLink href={typeof href === "string" ? rebase(href, base) : href} {...rest} />
}
