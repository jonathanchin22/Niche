import { getServerSession } from "@niche/auth/server"
import { acceptInvite } from "@niche/database"
import { INVITE_COOKIE } from "@niche/shared-types"
import { NextRequest, NextResponse } from "next/server"
import { APP_ID } from "@/lib/brew"

/**
 * Finishes an invite after sign-in: follows the inviter, forgets the cookie
 * and lands on home with a note saying so. Only ever acts on the cookie set by
 * tapping "join" on an invite page while signed out — never on a URL alone, so
 * a link can't make a signed-in person follow someone.
 */
export async function GET(request: NextRequest) {
  const home = new URL("/", request.url)
  const pending = request.cookies.get(INVITE_COOKIE)?.value
  const { supabase, user } = await getServerSession()
  if (!user) return NextResponse.redirect(new URL("/auth/login", request.url))
  if (!pending) return NextResponse.redirect(home)

  // New to brew (e.g. signed in with an account from boba): join first, then
  // home brings them back here.
  const { data: membership } = await supabase
    .from("app_memberships")
    .select("user_id")
    .eq("user_id", user.id)
    .eq("app_id", APP_ID)
    .maybeSingle()
  if (!membership) return NextResponse.redirect(new URL("/join", request.url))

  try {
    const result = await acceptInvite(supabase, { user_id: user.id, username: pending })
    if (result.status === "followed" || result.status === "already_following") {
      home.searchParams.set("invited_by", result.inviter.username)
    }
  } catch (err) {
    // Blocked either way, or a hiccup: land on home without the note.
    console.error("invite accept failed:", err instanceof Error ? err.message : err)
  }

  const response = NextResponse.redirect(home)
  response.cookies.delete(INVITE_COOKIE)
  return response
}
