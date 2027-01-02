"use client"

import { useState } from "react"

/** Puts a place on your "want to try" list, or takes it off. Changes straight away, and back if it couldn't be saved. */
export default function WantToTry({ saved, onSave, small = false }: { saved: boolean; onSave: (saved: boolean) => Promise<void>; small?: boolean }) {
  const [on, setOn] = useState(saved)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [popped, setPopped] = useState(false)
  const toggle = async () => {
    if (busy) return
    const next = !on
    setOn(next)
    setPopped(next)
    setBusy(true)
    setFailed(false)
    try {
      await onSave(next)
    } catch {
      setOn(!next)
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <button type="button" aria-pressed={on} aria-busy={busy} onClick={() => void toggle()} className={`btn ${on ? "btn-on" : "btn-secondary"}${small ? " btn-sm" : ""}`} style={{ gap: 8, padding: "0 16px" }}>
        <svg className={popped ? "pop" : undefined} width="14" height="16" viewBox="0 0 18 18" aria-hidden="true"><path d="M4 2 H14 V16 L9 12.5 L4 16 Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" fill={on ? "currentColor" : "none"} /></svg>
        {on ? "on your list" : "want to try"}
      </button>
      {failed && <span role="alert" style={{ width: "100%", fontSize: 14 }}>Couldn’t save that. Try again.</span>}
    </>
  )
}
