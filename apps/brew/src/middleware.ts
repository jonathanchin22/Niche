import { createServerClient } from "@supabase/ssr"
import { loginPath, safeNext } from "@niche/auth/paths"
import { NextResponse, type NextRequest } from "next/server"

const PUBLIC_ROUTES = ["/auth/", "/api/image/", "/join", "/privacy", "/terms", "/credits"]

/** The map home and the shops on it: anyone can look around before joining. */
const OPEN_TO_ALL = ["/", "/api/places/bbox"]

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

  // Not logged in: sign in first, then carry on to where they were headed.
  if (!user && !OPEN_TO_ALL.includes(pathname) && !PUBLIC_ROUTES.some((r) => pathname.startsWith(r))) {
    return NextResponse.redirect(new URL(loginPath(pathname + request.nextUrl.search), request.url))
  }

  // Already signed in: no need for the sign-in page.
  if (user && pathname === "/auth/login") {
    return NextResponse.redirect(new URL(safeNext(request.nextUrl.searchParams.get("next")), request.url))
  }

  return response
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.svg|manifest.json|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
}
