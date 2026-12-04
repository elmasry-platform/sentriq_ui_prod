"use client"

import { useCallback, useEffect, useState } from "react"
import { getSupabase } from "./supabase"

export interface PortalSession {
  accessToken: string
  userId: string
  email: string
}

function sameSession(prev: PortalSession | null, next: PortalSession | null): PortalSession | null {
  if (!next) return null
  if (
    prev &&
    prev.accessToken === next.accessToken &&
    prev.userId === next.userId &&
    prev.email === next.email
  ) {
    return prev
  }
  return next
}

export function usePortalSession() {
  const [session, setSession] = useState<PortalSession | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    getSupabase().auth.getSession()
      .then(({ data }) => {
        if (!active) return
        const next: PortalSession | null = data.session
          ? { accessToken: data.session.access_token, userId: data.session.user.id, email: data.session.user.email ?? "" }
          : null
        setSession((prev) => sameSession(prev, next))
        setLoading(false)
      })
      .catch(() => {
        if (active) {
          setSession(null)
          setLoading(false)
        }
      })
    const { data: sub } = getSupabase().auth.onAuthStateChange((_event, s) => {
      const next: PortalSession | null = s
        ? { accessToken: s.access_token, userId: s.user.id, email: s.user.email ?? "" }
        : null
      setSession((prev) => sameSession(prev, next))
    })
    return () => { active = false; sub.subscription.unsubscribe() }
  }, [])

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await getSupabase().auth.signInWithPassword({ email, password })
    if (error) throw new Error("invalid_credentials")
  }, [])

  const signOut = useCallback(async (_options?: { anyway?: boolean }) => {
    await getSupabase().auth.signOut()
  }, [])

  return { session, loading, signIn, signOut }
}
