/** Where to go after signing in: only ever a page on this site, never "//evil.com". */
export function safeNext(requested: string | null | undefined): string {
  if (!requested || !requested.startsWith("/") || requested.startsWith("//") || requested.includes("\\")) return "/"
  // Back to a sign-in page would just bounce.
  return requested.startsWith("/auth/login") ? "/" : requested
}

/** The sign-in page, remembering where someone was headed. */
export function loginPath(headedTo: string): string {
  const next = safeNext(headedTo)
  return next === "/" ? "/auth/login" : `/auth/login?next=${encodeURIComponent(next)}`
}
