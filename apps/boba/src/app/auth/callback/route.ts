import { createServerSupabaseClient } from "@niche/auth"
import { safeNext } from "@niche/auth/paths"
import { NextRequest, NextResponse } from "next/server"

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get("code")
  const next = safeNext(searchParams.get("next"))

  if (code) {
    const supabase = await createServerSupabaseClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (error) {
      console.error("auth callback: code exchange failed:", error.message)
      return NextResponse.redirect(`${origin}/auth/login?link=expired`)
    }

    const { data: { user } } = await supabase.auth.getUser()
    // A new password comes first; joining can wait.
    if (user && next !== "/auth/reset") {
      const { data: membership } = await supabase
        .from("app_memberships")
        .select("user_id")
        .eq("user_id", user.id)
        .eq("app_id", "boba")
        .maybeSingle()

      if (!membership) {
        return NextResponse.redirect(`${origin}/join?next=${encodeURIComponent(next)}`)
      }
    }
  }

  if (!code && searchParams.get("error")) return NextResponse.redirect(`${origin}/auth/login?link=expired`)
  return NextResponse.redirect(`${origin}${next}`)
}
