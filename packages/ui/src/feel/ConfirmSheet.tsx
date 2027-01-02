"use client"

import { useState } from "react"
import Sheet from "./Sheet"

/** Asks before something that can't be undone. */
export default function ConfirmSheet({ title, body, yes, busy, onYes, onClose }: {
  title: string
  body: string
  /** "delete it" */
  yes: string
  /** "deleting…" */
  busy: string
  /** Does it. Throws if it couldn't. */
  onYes: () => Promise<void>
  onClose: () => void
}) {
  const [working, setWorking] = useState(false)
  const [failed, setFailed] = useState(false)
  const go = async () => {
    setWorking(true)
    setFailed(false)
    try {
      await onYes()
    } catch {
      setFailed(true)
      setWorking(false)
    }
  }
  return (
    <Sheet label={title} onClose={onClose}>
      {close => (
        <div style={{ display: "flex", flexDirection: "column", gap: 12, padding: "14px 24px 4px" }}>
          <p className="t-title" style={{ fontSize: 26 }}>{title}</p>
          <p className="t-meta" style={{ fontSize: 14, lineHeight: 1.5, marginBottom: 6 }}>{body}</p>
          {failed && <p role="alert" style={{ fontSize: 14, fontWeight: 600 }}>That didn’t work. Try again.</p>}
          <button type="button" className="btn btn-primary" style={{ background: "var(--c-ink)", borderColor: "var(--c-ink)" }} disabled={working} onClick={() => void go()}>{working ? busy : yes}</button>
          <button type="button" className="btn btn-secondary" disabled={working} onClick={close}>keep it</button>
        </div>
      )}
    </Sheet>
  )
}
