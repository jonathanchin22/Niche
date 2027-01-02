"use client"

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"

const LEAVE_MS = 180

/** A sheet from the bottom of the screen. Escape, the backdrop, or `close` from its children puts it away. */
export default function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: (close: () => void) => ReactNode }) {
  const [leaving, setLeaving] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const done = useRef(onClose)
  done.current = onClose
  const close = useCallback(() => setLeaving(true), [])

  useEffect(() => {
    if (!leaving) return
    const t = setTimeout(() => done.current(), LEAVE_MS)
    return () => clearTimeout(t)
  }, [leaving])

  // Keeps the page behind still, and the keyboard inside, until it's put away.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    box.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { close(); return }
      if (e.key !== "Tab" || !box.current) return
      const stops = [...box.current.querySelectorAll<HTMLElement>("a[href], button:not(:disabled), input:not(:disabled), textarea:not(:disabled)")]
      const first = stops[0]
      const last = stops.at(-1)
      if (!first || !last) return
      const at = document.activeElement
      if (e.shiftKey && (at === first || at === box.current)) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus() }
    }
    window.addEventListener("keydown", onKey)
    return () => {
      window.removeEventListener("keydown", onKey)
      document.body.style.overflow = overflow
      before?.focus?.()
    }
  }, [close])

  return createPortal(
    <div className="sheet-back" role="presentation" data-leaving={leaving || undefined} onClick={close}>
      <div ref={box} className="sheet" role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} onClick={e => e.stopPropagation()}>{children(close)}</div>
    </div>,
    document.body,
  )
}
