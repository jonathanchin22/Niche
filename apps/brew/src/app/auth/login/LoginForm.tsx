"use client"

import { track } from "@niche/analytics"
import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { createClient, sendPasswordReset, signIn, signInWithOAuth, signUp } from "@niche/auth/client"
import { authMessage } from "@niche/auth/messages"
import { useGoogleEnabled } from "@niche/auth/use-google-enabled"
import { Photo, Tabs } from "@niche/ui/feel"
import { APP_ID } from "@/lib/brew"

type Mode = "signup" | "login"
type Screen = "welcome" | "form" | "forgot"
const TABS = [{ key: "signup", label: "create account" }, { key: "login", label: "sign in" }] as const

export default function LoginForm({ next, expiredLink }: {
  /** Where they were headed: a shared link, say. */
  next: string
  /** They came from an emailed link that had run out. */
  expiredLink: boolean
}) {
  const router = useRouter()
  const [screen, setScreen] = useState<Screen>(expiredLink ? "forgot" : "welcome")
  const [mode, setMode] = useState<Mode>("signup")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [shown, setShown] = useState(false)
  const [username, setUsername] = useState("")
  const [displayName, setDisplayName] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(expiredLink ? "That link has run out. Here’s how to get a new one." : null)
  const [sent, setSent] = useState<"confirm" | "reset" | null>(null)
  const googleEnabled = useGoogleEnabled()

  const callback = (to: string) => `${window.location.origin}/auth/callback?next=${encodeURIComponent(to)}`
  const open = (s: Screen, m: Mode = mode) => { setScreen(s); setMode(m); setError(null); setSent(null) }

  // After signing in, send people who haven't joined brew yet to the one-tap join screen.
  async function routeAfterAuth() {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const { data: membership } = await supabase.from("app_memberships").select("user_id").eq("user_id", user.id).eq("app_id", APP_ID).maybeSingle()
    router.push(membership ? next : `/join?next=${encodeURIComponent(next)}`)
    router.refresh()
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      if (screen === "forgot") {
        await sendPasswordReset(email, callback("/auth/reset"))
        setSent("reset")
      } else if (mode === "signup") {
        const { needsEmailConfirmation } = await signUp({
          email, password, username, display_name: displayName, source_app_id: APP_ID, emailRedirectTo: callback(next),
        })
        track("signed_up", { method: "email" })
        if (needsEmailConfirmation) setSent("confirm")
        else { router.push(next); router.refresh(); return }
      } else {
        await signIn({ email, password })
        track("signed_in", { method: "email" })
        await routeAfterAuth()
        return // still leaving: keep the button busy until the page changes
      }
    } catch (err: unknown) {
      setError(authMessage(err))
    }
    setLoading(false)
  }

  async function handleGoogle() {
    setError(null)
    try {
      await signInWithOAuth("google", callback(next))
    } catch (err: unknown) {
      setError(authMessage(err))
    }
  }

  const quiet = { minHeight: 44, background: "none", border: "none", cursor: "pointer" } as const

  return (
    <main className="page-in" style={{ minHeight: "100svh", maxWidth: 430, margin: "0 auto", display: "flex", flexDirection: "column", paddingBottom: 28 }}>
      {screen === "welcome" && (
        <Photo src="/img/signin.jpg" alt="Two lattes on a wooden table among plants" eager sizes="(max-width: 430px) 100vw, 430px" style={{ width: "100%", height: "46svh", minHeight: 280, objectFit: "cover", background: "var(--c-tint)", borderRadius: "0" }} />
      )}

      <section style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, padding: screen === "welcome" ? "30px 24px 0" : "72px 24px 0", textAlign: "center" }}>
        <span className="t-display" style={{ fontStyle: "italic", fontSize: 76, lineHeight: 0.85 }}>brew.</span>
        <p className="t-hand" style={{ fontSize: 23, color: "var(--c-mid)" }}>every cup, remembered</p>
      </section>

      {sent ? (
        <div role="status" className="rise" style={{ display: "flex", flexDirection: "column", gap: 10, padding: "28px 24px 0", textAlign: "center" }}>
          <p className="t-title" style={{ fontSize: 26 }}>check your email</p>
          <p className="t-meta" style={{ fontSize: 14, lineHeight: 1.5, marginBottom: 8 }}>
            {sent === "confirm" ? `We sent a link to ${email}. Open it to finish creating your account.` : `If ${email} has an account, a link to set a new password is on its way.`}
          </p>
          <button type="button" onClick={() => open("form", "login")} className="btn btn-secondary">back to sign in</button>
        </div>
      ) : screen === "welcome" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, padding: "26px 24px 0" }}>
          {googleEnabled && <button type="button" onClick={handleGoogle} className="btn btn-primary">continue with Google</button>}
          <button type="button" onClick={() => open("form", "signup")} className={`btn ${googleEnabled ? "btn-secondary" : "btn-primary"}`}>create an account</button>
          <button type="button" onClick={() => open("form", "login")} className="btn btn-secondary">sign in</button>
          <Link href="/" className="t-meta" style={{ alignSelf: "center", display: "flex", alignItems: "center", minHeight: 44, fontSize: 14, textDecoration: "underline", textUnderlineOffset: 3 }}>look around first</Link>
          {error && <p role="alert" className="t-meta" style={{ textAlign: "center" }}>{error}</p>}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="rise" style={{ display: "flex", flexDirection: "column", gap: 12, padding: "28px 24px 0" }}>
          {screen === "forgot" ? (
            <div style={{ display: "grid", gap: 6, paddingBottom: 6, textAlign: "center" }}>
              <h1 className="t-title" style={{ fontSize: 26 }}>forgot your password?</h1>
              <p className="t-meta" style={{ fontSize: 14 }}>Happens to everyone. We’ll email you a link to set a new one.</p>
            </div>
          ) : (
            <div style={{ marginBottom: 6 }}><Tabs label="Sign in or create an account" tabs={TABS} value={mode} onChange={m => open("form", m)} /></div>
          )}

          {screen === "form" && mode === "signup" && (
            <>
              <label className="sr-only" htmlFor="username">Username</label>
              <input id="username" className="field" value={username} onChange={e => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ""))} placeholder="username" minLength={2} maxLength={30} autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="username" required />
              <label className="sr-only" htmlFor="display">Your name</label>
              <input id="display" className="field" value={displayName} onChange={e => setDisplayName(e.target.value)} placeholder="your name" maxLength={50} autoComplete="name" />
            </>
          )}
          <label className="sr-only" htmlFor="email">Email</label>
          <input id="email" className="field" type="email" inputMode="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="email" autoCapitalize="none" autoComplete="email" required />
          {screen === "form" && (
            <div style={{ position: "relative" }}>
              <label className="sr-only" htmlFor="password">Password</label>
              <input id="password" className="field" type={shown ? "text" : "password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={mode === "login" ? 6 : 8} required style={{ paddingRight: 70 }} />
              <button type="button" aria-pressed={shown} aria-label="Show password" onClick={() => setShown(s => !s)} className="t-meta" style={{ ...quiet, position: "absolute", right: 6, top: 0, padding: "0 10px" }}>{shown ? "hide" : "show"}</button>
            </div>
          )}

          {error && <p role="alert" style={{ fontSize: 14, lineHeight: 1.45, textAlign: "center" }}>{error}</p>}

          <button type="submit" disabled={loading} className="btn btn-primary" style={{ marginTop: 6 }}>
            {loading ? "one moment…" : screen === "forgot" ? "email me a link" : mode === "login" ? "sign in" : "create account"}
          </button>
          {screen === "form" && mode === "signup" && (
            <p className="t-meta" style={{ fontSize: 12, lineHeight: 1.5, textAlign: "center" }}>
              By joining you agree to the <Link href="/terms" style={{ textDecoration: "underline" }}>terms</Link> and <Link href="/privacy" style={{ textDecoration: "underline" }}>privacy policy</Link>.
            </p>
          )}
          <div style={{ display: "flex", justifyContent: "center", gap: 18 }}>
            <button type="button" onClick={() => (screen === "forgot" ? open("form", "login") : open("welcome"))} className="t-meta" style={quiet}>← back</button>
            {screen === "form" && mode === "login" && <button type="button" onClick={() => open("forgot")} className="t-meta" style={quiet}>forgot password?</button>}
          </div>
        </form>
      )}

      <p className="t-label" style={{ marginTop: "auto", paddingTop: 28, textAlign: "center", letterSpacing: "0.14em" }}>one niche account · brew &amp; boba</p>
    </main>
  )
}
