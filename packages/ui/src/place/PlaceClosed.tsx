"use client"

import { useState } from "react"

const quiet = { minHeight: 44, padding: "0 4px", background: "none", border: 0, color: "var(--c-mid)", font: "inherit", fontSize: 14, textDecoration: "underline", textUnderlineOffset: 3, cursor: "pointer" } as const

/**
 * "Closed for good?" on a place, and its opposite on one marked closed.
 * One report doesn't hide a place from everyone unless it's from someone
 * trusted to check, so it says what happened.
 */
export default function PlaceClosed({ name, closed, said, onSay, onClosed }: {
  name: string
  closed: boolean
  /** What you've said about it before, if anything. */
  said: boolean | null
  /** Says it's closed or open, or takes that back (null). Resolves to whether it now counts as closed. */
  onSay: (closed: boolean | null) => Promise<boolean>
  onClosed?: () => void
}) {
  const [now, setNow] = useState({ closed, said })
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  const say = async (answer: boolean | null) => {
    setBusy(true)
    setFailed(false)
    try {
      const nowClosed = await onSay(answer)
      setNow({ closed: nowClosed, said: answer })
      setAsking(false)
      if (nowClosed && !now.closed) onClosed?.()
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  const button = (label: string, answer: boolean | null) => <button type="button" style={quiet} disabled={busy} onClick={() => void say(answer)}>{label}</button>

  return (
    <div role="group" aria-label="Is it still open?" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "center", columnGap: 10, fontSize: 14, color: "var(--c-mid)", textAlign: "center" }}>
      {now.closed
        ? <><span role="status" style={{ width: "100%" }}>Closed for good, so it’s off the map.</span>{now.said === true ? button("undo", null) : button("it’s still open", false)}</>
        : now.said === true
          ? <><span role="status" style={{ width: "100%" }}>Thanks. It comes off the map when one more person says so.</span>{button("undo", null)}</>
          : asking
            ? <><span style={{ width: "100%" }}>Has {name} closed for good?</span>{button("yes, it’s closed", true)}<button type="button" style={quiet} onClick={() => setAsking(false)}>no</button></>
            : <button type="button" style={quiet} onClick={() => setAsking(true)}>closed for good?</button>}
      {failed && <span role="alert" style={{ width: "100%" }}>Couldn’t send that. Try again.</span>}
    </div>
  )
}
