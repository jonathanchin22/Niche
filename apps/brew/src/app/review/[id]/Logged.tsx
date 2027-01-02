"use client"

import { useEffect } from "react"
import { usePathname } from "next/navigation"

/** A small cheer right after you log one, saying where it landed. Once only: a refresh or a shared link won't repeat it. */
export default function Logged({ position, total }: { position: number | null; total: number }) {
  const pathname = usePathname()
  useEffect(() => { window.history.replaceState(window.history.state, "", pathname) }, [pathname])
  const line = total <= 1 ? "Your first cup. Here’s to many more."
    : position === 1 ? `Your new number one, out of ${total}.`
      : position ? `It’s number ${position} of your ${total} cups.` : `That’s ${total} cups now.`
  return (
    <div role="status" className="logged logged-beans">
      <i aria-hidden="true" /><i aria-hidden="true" /><i aria-hidden="true" />
      <span style={{ display: "grid", gap: 2 }}>
        <b className="t-title" style={{ fontSize: 20 }}>logged</b>
        <span className="t-meta" style={{ fontSize: 14 }}>{line}</span>
      </span>
    </div>
  )
}
