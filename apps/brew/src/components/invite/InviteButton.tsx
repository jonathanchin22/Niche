"use client"

import { track } from "@niche/analytics"
import { useEffect, useState } from "react"

/**
 * Shares the signed-in person's invite link (/i/<username>): the system share
 * sheet where there is one, otherwise copies it. Whoever joins from it
 * follows them, so their first page already has someone's cups on it.
 */
export default function InviteButton({ username, label = "invite a friend", variant = "primary", showLink = false }: {
  username: string
  label?: string
  variant?: "primary" | "secondary" | "sm"
  /** Print the link under the button, for people who'd rather paste it themselves. */
  showLink?: boolean
}) {
  const [url, setUrl] = useState(`/i/${username}`)
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle")

  useEffect(() => { setUrl(`${window.location.origin}/i/${username}`) }, [username])

  useEffect(() => {
    if (status !== "copied") return
    const t = setTimeout(() => setStatus("idle"), 2400)
    return () => clearTimeout(t)
  }, [status])

  async function share() {
    const text = "Come log cups with me on brew — you'll see mine, I'll see yours."
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "brew", text, url })
        track("invite_shared", { method: "share" })
        return
      } catch (err) {
        // Closing the share sheet isn't a failure; anything else falls back to copying.
        if (err instanceof DOMException && err.name === "AbortError") return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      setStatus("copied")
      track("invite_shared", { method: "copy" })
    } catch {
      setStatus("manual")
    }
  }

  const className = variant === "sm" ? "btn btn-sm btn-secondary" : `btn ${variant === "primary" ? "btn-primary" : "btn-secondary"}`

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: variant === "sm" ? "flex-start" : "stretch" }}>
      <button type="button" onClick={share} className={className} style={variant === "sm" ? { padding: "0 16px" } : undefined}>
        {status === "copied" ? "link copied" : label}
      </button>
      {(showLink || status === "manual") && (
        <>
          <label className="sr-only" htmlFor={`invite-link-${username}`}>Your invite link</label>
          <input
            id={`invite-link-${username}`}
            className="field"
            readOnly
            value={url}
            onFocus={e => e.currentTarget.select()}
            style={{ fontFamily: "var(--font-mono)", fontSize: 12, textAlign: "center", color: "var(--c-mid)" }}
          />
        </>
      )}
      <span aria-live="polite" className="sr-only">{status === "copied" ? "Invite link copied" : status === "manual" ? "Couldn't copy — select the link to copy it yourself" : ""}</span>
    </div>
  )
}
