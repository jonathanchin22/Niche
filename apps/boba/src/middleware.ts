import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"
import { INVITE_COOKIE } from "@niche/shared-types"

// /i/<username> invite pages are for people who don't have an account yet.
const PUBLIC_ROUTES = ["/auth/login", "/auth/signup", "/auth/callback", "/join", "/privacy", "/terms", "/credits", "/i/"]

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return request.cookies.getAll() },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // Refreshes an expired session (writing new cookies) and verifies the JWT
  // locally against the project's signing keys — no Auth server round trip.
  const { data } = await supabase.auth.getClaims()
  const user = data?.claims?.sub ? data.claims : null
  const pathname = request.nextUrl.pathname

  // Not logged in — redirect to login (except public routes)
  if (!user && !PUBLIC_ROUTES.some((r) => pathname.startsWith(r))) {
    return NextResponse.redirect(new URL("/auth/login", request.url))
  }

  // Logged in but on login/signup page — redirect home
  if (user && (pathname === "/auth/login" || pathname === "/auth/signup")) {
    return NextResponse.redirect(new URL("/", request.url))
  }

  // Signed in with an invite still pending (every sign-in path ends on home):
  // finish it. Skipped for prefetches so hovering a link never follows anyone.
  const isPrefetch = request.headers.get("next-router-prefetch") === "1" || request.headers.get("purpose") === "prefetch"
  if (user && !isPrefetch && pathname === "/" && request.cookies.get(INVITE_COOKIE)?.value) {
    const redirect = NextResponse.redirect(new URL("/invite/accept", request.url))
    // Keep any session cookies refreshed above.
    response.cookies.getAll().forEach(cookie => redirect.cookies.set(cookie))
    return redirect
  }

  return response
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.svg|manifest.json|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
}
