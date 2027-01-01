"use client"

import { useEffect, useState } from "react"
import { isGoogleEnabled } from "./client"

/** Whether to offer Google: false until Supabase confirms the provider is switched on. */
export function useGoogleEnabled(): boolean {
  const [enabled, setEnabled] = useState(false)
  useEffect(() => {
    let current = true
    isGoogleEnabled().then(on => { if (current) setEnabled(on) })
    return () => { current = false }
  }, [])
  return enabled
}
