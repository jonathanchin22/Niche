import { getServerSession } from "@niche/auth/server"
import { INVITE_COOKIE, INVITE_COOKIE_MAX_AGE, normalizeInviteUsername } from "@niche/shared-types"
import { NextRequest, NextResponse } from "next/server"

/**
 * "Join boba with <name>" from an invite page. Signed out: remember who
 * invited you and go to sign-in; after any sign-in method you land on home,
 * where the middleware finishes the invite. Signed in: nothing to remember —
 * back to the invite page, which offers an ordinary follow button.
 */
export async function GET(request: NextRequest, { params }: { params: { username: string } }) {
  const username = normalizeInviteUsername(params.username)
  if (!username) return NextResponse.redirect(new URL("/auth/login", request.url))

  const { user } = await getServerSession()
  if (user) return NextResponse.redirect(new URL(`/i/${username}`, request.url))

  const response = NextResponse.redirect(new URL(`/auth/login?invite=${encodeURIComponent(username)}`, request.url))
  response.cookies.set(INVITE_COOKIE, username, {
    path: "/",
    maxAge: INVITE_COOKIE_MAX_AGE,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    // Read by the sign-in page to keep the "you'll follow <name>" note across tabs.
    httpOnly: false,
  })
  return response
}
