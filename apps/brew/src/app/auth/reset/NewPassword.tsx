"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { setNewPassword } from "@niche/auth/client"
import { authMessage } from "@niche/auth/messages"

export default function NewPassword({ email }: { email: string | null }) {
  const router = useRouter()
  const [password, setPassword] = useState("")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await setNewPassword(password)
      router.replace("/")
      router.refresh()
    } catch (err: unknown) {
      setError(authMessage(err))
      setSaving(false)
    }
  }
  return (
    <main className="page-in" style={{ minHeight: "100svh", maxWidth: 430, margin: "0 auto", padding: "72px 24px 28px", display: "flex", flexDirection: "column", gap: 26, textAlign: "center" }}>
      <div><span className="t-display" style={{ fontStyle: "italic", fontSize: 76, lineHeight: 0.85 }}>brew.</span></div>
      <form onSubmit={save} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <h1 className="t-title" style={{ fontSize: 26 }}>pick a new password</h1>
        {email && <p className="t-meta">for {email}</p>}
        <input type="email" name="username" autoComplete="username" value={email ?? ""} readOnly hidden />
        <label className="sr-only" htmlFor="new-password">New password</label>
        <input id="new-password" className="field" type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="at least 8 characters" minLength={8} autoComplete="new-password" required />
        {error && <p role="alert" style={{ fontSize: 14 }}>{error}</p>}
        <button type="submit" disabled={saving} className="btn btn-primary">{saving ? "saving…" : "save and carry on"}</button>
      </form>
    </main>
  )
}
