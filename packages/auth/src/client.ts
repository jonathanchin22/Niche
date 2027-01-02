import { createBrowserClient } from "@supabase/ssr"
import type { AppId, User, AppMembership } from "@niche/shared-types"

// ─── Client-side Supabase client (used in React components) ──────────────────
export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  // During local builds (e.g. inside `next build` without env vars), we don't
  // want this to crash. The app will still work at runtime once the env vars
  // are provided by the deployment environment.
  if (!url || !key) {
    // Minimal no-op stub to satisfy usage in client components.
    // Most Supabase calls are made at runtime in the browser.
    return {
      auth: {
        getUser: async () => ({ data: { user: null } }),
        signOut: async () => ({ error: null }),
        signInWithPassword: async () => ({ error: null, data: null }),
        signUp: async () => ({ error: null, data: null }),
        signInWithOAuth: async () => ({ error: null, data: null }),
      },
      from: () => ({ select: async () => ({ data: null, error: null }) }),
    } as any
  }

  return createBrowserClient(url, key)
}

// ─── Sign up — creates the shared account ────────────────────────────────────
export async function signUp({
  email,
  password,
  username,
  display_name,
  source_app_id,
  emailRedirectTo,
}: {
  email: string
  password: string
  username: string
  display_name: string
  source_app_id: AppId
  emailRedirectTo: string
}): Promise<{ needsEmailConfirmation: boolean }> {
  const supabase = createClient()
  // Must match the profiles.username check constraint (^[a-z0-9_.]+$), otherwise
  // the handle_new_user trigger fails and Supabase reports "Database error saving new user".
  const normalizedUsername = username.trim().toLowerCase()
  if (!/^[a-z0-9_.]{2,30}$/.test(normalizedUsername)) {
    throw new Error("Username must be 2–30 characters: letters, numbers, _ or .")
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo,
      data: {
        username: normalizedUsername,
        display_name: display_name.trim() || normalizedUsername,
        source_app_id,
      },
    },
  })

  if (error) throw error
  // No session means Supabase is waiting for the link in the email.
  return { needsEmailConfirmation: !!data?.user && !data.session }
}

// ─── Is Google sign-in switched on in Supabase? ─────────────────────────────
export async function isGoogleEnabled(): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return false
  try {
    const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } })
    if (!res.ok) return false
    const settings: { external?: { google?: boolean } } = await res.json()
    return settings.external?.google === true
  } catch (e) {
    console.warn("couldn't read auth settings:", e)
    return false
  }
}

// ─── Sign in ──────────────────────────────────────────────────────────────────
export async function signIn({ email, password }: { email: string; password: string }) {
  const supabase = createClient()
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw error
  return data
}

// ─── Forgotten password ──────────────────────────────────────────────────────
/** Emails a link that signs you in on the "new password" page. Says nothing about whether the account exists. */
export async function sendPasswordReset(email: string, redirectTo: string): Promise<void> {
  const { error } = await createClient().auth.resetPasswordForEmail(email, { redirectTo })
  if (error) throw error
}

export async function setNewPassword(password: string): Promise<void> {
  const { error } = await createClient().auth.updateUser({ password })
  if (error) throw error
}

// ─── Sign in with Google / Apple (OAuth) ─────────────────────────────────────
export async function signInWithOAuth(provider: "google" | "apple", redirectTo: string) {
  const supabase = createClient()
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo },
  })
  if (error) throw error
  return data
}

// ─── Sign out ─────────────────────────────────────────────────────────────────
export async function signOut() {
  const supabase = createClient()
  const { error } = await supabase.auth.signOut()
  if (error) throw error
}

// ─── Get current session user ─────────────────────────────────────────────────
export async function getCurrentUser(): Promise<User | null> {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const { data } = await supabase
    .from("profiles")
    .select("*, app_memberships(*)")
    .eq("id", user.id)
    .maybeSingle()

  return data ? ({ ...data, email: user.email } as User) : null
}

// ─── Join a new app with an existing account ──────────────────────────────────
export async function joinApp(app_id: AppId): Promise<AppMembership> {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Not authenticated")

  // ignoreDuplicates returns no row when the membership already exists, so
  // read it back separately instead of chaining .single() onto the upsert.
  const { error } = await supabase
    .from("app_memberships")
    .upsert(
      { user_id: user.id, app_id },
      { onConflict: "user_id,app_id", ignoreDuplicates: true }
    )
  if (error) throw error

  const { data, error: fetchError } = await supabase
    .from("app_memberships")
    .select("*")
    .eq("user_id", user.id)
    .eq("app_id", app_id)
    .single()

  if (fetchError) throw fetchError
  return data as AppMembership
}

// ─── Check if user is a member of a specific app ─────────────────────────────
export async function isAppMember(app_id: AppId): Promise<boolean> {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return false

  const { data } = await supabase
    .from("app_memberships")
    .select("user_id")
    .eq("user_id", user.id)
    .eq("app_id", app_id)
    .maybeSingle()

  return !!data
}