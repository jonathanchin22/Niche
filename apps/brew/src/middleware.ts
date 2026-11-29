import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"
import { INVITE_COOKIE } from "@niche/shared-types"

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return request.cookies.getAll() },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // Refreshes an expired session (writing new cookies) and verifies the JWT
  // locally against the project's signing keys — no Auth server round trip.
  const { data } = await supabase.auth.getClaims()
  const user = data?.claims?.sub ? data.claims : null

  const isAuthRoute = request.nextUrl.pathname.startsWith("/auth")
  // /i/<username> invite pages are for people who don't have an account yet.
  const isInviteRoute = request.nextUrl.pathname.startsWith("/i/")
  const isPublicRoute = isAuthRoute || isInviteRoute || ["/privacy", "/terms", "/credits"].includes(request.nextUrl.pathname)

  if (!user && !isPublicRoute) {
    const url = request.nextUrl.clone()
    url.pathname = "/auth/login"
    return NextResponse.redirect(url)
  }

  if (user && request.nextUrl.pathname === "/auth/login") {
    const url = request.nextUrl.clone()
    url.pathname = "/"
    return NextResponse.redirect(url)
  }

  // Signed in with an invite still pending (every sign-in path ends on home):
  // finish it. Skipped for prefetches so hovering a link never follows anyone.
  const isPrefetch = request.headers.get("next-router-prefetch") === "1" || request.headers.get("purpose") === "prefetch"
  if (user && !isPrefetch && request.nextUrl.pathname === "/" && request.cookies.get(INVITE_COOKIE)?.value) {
    const url = request.nextUrl.clone()
    url.pathname = "/invite/accept"
    url.search = ""
    const redirect = NextResponse.redirect(url)
    // Keep any session cookies refreshed above.
    supabaseResponse.cookies.getAll().forEach(cookie => redirect.cookies.set(cookie))
    return redirect
  }

  return supabaseResponse
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.svg|manifest.json|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
}
