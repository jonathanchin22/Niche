"use client"

import { track } from "@niche/analytics"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { createClient, signIn, signInWithOAuth, signUp } from "@niche/auth/client"
import { useGoogleEnabled } from "@niche/auth/use-google-enabled"
import { Wordmark } from "@/components/home/Cover"

type Mode = "login" | "signup"

export default function LoginPage() {
  const router = useRouter()
  const [showEmail, setShowEmail] = useState(false)
  const [mode, setMode] = useState<Mode>("login")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [username, setUsername] = useState("")
  const [displayName, setDisplayName] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmEmail, setConfirmEmail] = useState<string | null>(null)
  const googleEnabled = useGoogleEnabled()

  // After signing in, send people who haven't joined boba yet to the one-tap join screen.
  async function routeAfterAuth() {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const { data: membership } = await supabase
      .from("app_memberships")
      .select("user_id")
      .eq("user_id", user.id)
      .eq("app_id", "boba")
      .maybeSingle()
    router.push(membership ? "/" : "/join")
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      if (mode === "signup") {
        const { needsEmailConfirmation } = await signUp({
          email, password, username, display_name: displayName, source_app_id: "boba",
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        })
        track("signed_up", { method: "email" })
        if (needsEmailConfirmation) { setConfirmEmail(email); return }
        router.push("/")
      } else {
        await signIn({ email, password })
        track("signed_in", { method: "email" })
        await routeAfterAuth()
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong")
    } finally {
      setLoading(false)
    }
  }

  async function handleGoogle() {
    setError(null)
    try {
      await signInWithOAuth("google", `${window.location.origin}/auth/callback`)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Couldn't reach Google")
    }
  }

  return (
    <div style={{ minHeight: "100svh", maxWidth: 430, margin: "0 auto", display: "flex", flexDirection: "column", paddingBottom: 28 }}>
      {!showEmail && (
        <img src="/img/signin.jpg" alt="A milk tea with pearls held up against cherry blossom" style={{ width: "100%", height: "46svh", minHeight: 280, objectFit: "cover", background: "var(--c-tint)", borderRadius: "0 0 28px 28px" }} />
      )}

      <section style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, padding: showEmail ? "72px 24px 0" : "30px 24px 0", textAlign: "center" }}>
        <Wordmark size={72} />
        <p className="t-hand" style={{ fontSize: 23, color: "var(--c-mid)" }}>bubble tea, ranked by fans</p>
      </section>

      {confirmEmail ? (
        <div role="status" style={{ display: "flex", flexDirection: "column", gap: 10, padding: "28px 24px 0", textAlign: "center" }}>
          <p className="t-title" style={{ fontSize: 24 }}>check your email</p>
          <p className="t-meta" style={{ lineHeight: 1.5 }}>We sent a link to {confirmEmail}. Open it to finish creating your account.</p>
          <button type="button" onClick={() => { setConfirmEmail(null); setMode("login") }} className="btn btn-secondary">back to sign in</button>
        </div>
      ) : !showEmail ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, padding: "26px 24px 0" }}>
          {googleEnabled && <button type="button" onClick={handleGoogle} className="btn btn-primary">continue with Google</button>}
          <button type="button" onClick={() => setShowEmail(true)} className={googleEnabled ? "btn btn-secondary" : "btn btn-primary"}>{googleEnabled ? "use email instead" : "continue with email"}</button>
          {error && <p role="alert" className="t-meta" style={{ textAlign: "center" }}>{error}</p>}
        </div>
      ) : (
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 12, padding: "28px 24px 0" }}>
          <div role="tablist" aria-label="Sign in or create an account" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", marginBottom: 6 }}>
            {(["login", "signup"] as Mode[]).map(m => (
              <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setError(null) }} style={{
                height: 44, background: "none", border: "none", cursor: "pointer", fontSize: 14,
                fontWeight: mode === m ? 600 : 400, color: mode === m ? "var(--c-ink)" : "var(--c-mid)",
                borderBottom: mode === m ? "2px solid var(--c-jade)" : "1px solid var(--c-rule)",
              }}>
                {m === "login" ? "sign in" : "create account"}
              </button>
            ))}
          </div>

          {mode === "signup" && (
            <>
              <label className="sr-only" htmlFor="username">Username</label>
              <input id="username" className="field" value={username} onChange={e => setUsername(e.target.value)} placeholder="username" autoCapitalize="none" autoComplete="username" required />
              <label className="sr-only" htmlFor="display">Your name</label>
              <input id="display" className="field" value={displayName} onChange={e => setDisplayName(e.target.value)} placeholder="your name" autoComplete="name" />
            </>
          )}
          <label className="sr-only" htmlFor="email">Email</label>
          <input id="email" className="field" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="email" autoComplete="email" required />
          <label className="sr-only" htmlFor="password">Password</label>
          <input id="password" className="field" type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={6} required />

          {error && <p role="alert" className="t-meta">{error}</p>}

          <button type="submit" disabled={loading} className="btn btn-primary" style={{ marginTop: 6 }}>
            {loading ? "one moment…" : mode === "login" ? "sign in" : "create account"}
          </button>
          <button type="button" onClick={() => { setShowEmail(false); setError(null) }} className="t-meta" style={{ height: 44, background: "none", border: "none", cursor: "pointer" }}>
            ← back
          </button>
        </form>
      )}

      <p className="t-label" style={{ marginTop: "auto", paddingTop: 28, textAlign: "center", letterSpacing: "0.14em" }}>one niche account · boba &amp; brew</p>
    </div>
  )
}
