const HOST = "https://nominatim.openstreetmap.org"
/** The service's rule: at most one request a second from an app. */
const SPACING_MS = 1_100

let free = 0

/** Every call to OpenStreetMap's Nominatim goes through here, so they're always spaced out however fast people search. */
export async function nominatim(path: "search" | "reverse", params: URLSearchParams, signal?: AbortSignal): Promise<Response> {
  const wait = Math.max(0, free - Date.now())
  free = Date.now() + wait + SPACING_MS
  if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait))
  signal?.throwIfAborted()
  return fetch(`${HOST}/${path}?${params}`, { signal })
}
