"use client"

import { useCallback, useEffect, useState } from "react"

const KEEP_MS = 12 * 60 * 60 * 1000

/** What was being written, if it was recent. Exported for tests. */
export function readDraft<T>(raw: string | null, now: number): T | null {
  if (!raw) return null
  try {
    const { at, draft } = JSON.parse(raw) as { at: number; draft: T }
    return now - at < KEEP_MS ? draft : null
  } catch {
    return null
  }
}

/**
 * Keeps a half-written form on this device, so leaving by accident doesn't
 * lose it. `restore` runs once with what was kept; `dismiss` stops
 * saying so; `clear` forgets it and stops keeping (it's been sent).
 * `draft` is null while there's nothing worth keeping.
 */
export function useDraft<T>(key: string, draft: T | null, restore: (draft: T) => void): { restored: boolean; dismiss: () => void; clear: () => void } {
  const [restored, setRestored] = useState(false)
  const [ready, setReady] = useState(false)
  const json = draft === null ? null : JSON.stringify(draft)

  useEffect(() => {
    let kept: T | null = null
    try { kept = readDraft<T>(localStorage.getItem(key), Date.now()) } catch { /* private mode: nothing kept */ }
    if (kept) { restore(kept); setRestored(true) }
    setReady(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the form opens
  }, [key])

  useEffect(() => {
    if (!ready) return
    try {
      if (json === null) localStorage.removeItem(key)
      else localStorage.setItem(key, `{"at":${Date.now()},"draft":${json}}`)
    } catch { /* private mode or full: the form still works */ }
  }, [key, json, ready])

  const clear = useCallback(() => {
    setReady(false)
    setRestored(false)
    try { localStorage.removeItem(key) } catch { /* nothing was kept */ }
  }, [key])
  const dismiss = useCallback(() => setRestored(false), [])
  return { restored, dismiss, clear }
}
