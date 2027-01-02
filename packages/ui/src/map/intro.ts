/** The opening: the camera starts on you and pulls back while places land. Pure timing and geometry. */

export interface IntroPlace { id: string; name: string; lat: number; lng: number; score: number | null; quiet?: boolean }

export interface Landing {
  id: string
  /** When it lands, in ms from the start. */
  at: number
  /** Whether it gets a few words beside it. */
  speaks: boolean
}

export const INTRO_MS = 5600
/** At least this long between two landings, and between two speech bubbles. */
const GAP_MS = 75
const DWELL_MS = 400
const MAX_PLACES = 28
const MAX_RATED = 14
const MAX_SPEAKING = 9

/** Leaves gently, arrives slowly, never stops in between. */
export const introEase = (t: number) => 1 - (1 - t ** 1.3) ** 2.4

/** Metres east and south of `from`. */
export function offsetMetres(from: { lat: number; lng: number }, to: { lat: number; lng: number }): [number, number] {
  return [(to.lng - from.lng) * 111_320 * Math.cos((from.lat * Math.PI) / 180), -(to.lat - from.lat) * 111_320]
}

/** Metres under one screen pixel at a MapLibre zoom (512 px tiles). */
export const metresPerPixel = (lat: number, zoom: number) => (78_271.517 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom

/** The zoom at which `metres` cover `px` pixels. */
export const zoomToFit = (lat: number, metres: number, px: number) =>
  Math.log2((78_271.517 * Math.cos((lat * Math.PI) / 180) * px) / metres)

/** The widest view that still counts as one neighbourhood, which the apps fill in with shops when it's new. */
const FILL_IN_DEG = 0.058

/** How close to look at a searched area: a city's centre, a whole neighbourhood, or a region in full. */
export function areaZoom({ west, south, east, north }: { west: number; south: number; east: number; north: number }, { width, height }: { width: number; height: number }): number {
  const lat = (south + north) / 2
  const cos = Math.cos((lat * Math.PI) / 180)
  const fit = Math.min(zoomToFit(lat, Math.max(north - south, 1e-4) * 111_320, height * 0.6), zoomToFit(lat, Math.max(east - west, 1e-4) * 111_320 * cos, width * 0.9))
  if (fit < 7.5) return Math.max(3, fit)
  const filled = Math.max(zoomToFit(lat, FILL_IN_DEG * 111_320, height), zoomToFit(lat, FILL_IN_DEG * 111_320 * cos, width))
  return Math.min(15.5, Math.max(fit, filled))
}

/** How far out to end up: the nearest dozen or so, but neither one street nor the whole region. */
export function introReach(distances: number[], count = 12): number {
  const sorted = [...distances].sort((a, b) => a - b)
  const d = sorted[Math.min(count, sorted.length) - 1] ?? 2000
  return Math.min(8000, Math.max(1200, d * 1.1))
}

/** Which places land, when each crosses into view, and who speaks: rated ones first, then whoever fits the gaps. */
export function planIntro(
  places: IntroPlace[],
  from: { lat: number; lng: number },
  { fromZoom, toZoom, edgePx, ms = INTRO_MS }: { fromZoom: number; toZoom: number; edgePx: number; ms?: number },
): Landing[] {
  const reach = edgePx * 1.25 * metresPerPixel(from.lat, toZoom)
  const near = places
    .map(p => ({ ...p, r: Math.hypot(...offsetMetres(from, p)) }))
    .filter(p => p.r <= reach && !(p.quiet && p.score == null))
    .sort((a, b) => a.r - b.r || (a.id < b.id ? -1 : 1))
  const rated = near.filter(p => p.score != null).slice(0, MAX_RATED)
  const chosen = new Set(rated.map(p => p.id))
  for (const p of near) if (chosen.size < MAX_PLACES) chosen.add(p.id)
  const shown = near.filter(p => chosen.has(p.id))

  let last = -GAP_MS
  const timed = shown.map(p => {
    let t = 0
    while (t < 0.84 && p.r / metresPerPixel(from.lat, fromZoom + (toZoom - fromZoom) * introEase(t)) > edgePx) t += 0.004
    last = Math.max(t * ms, last + GAP_MS)
    return { ...p, at: last }
  })
  // Too many to fit: squeeze the tail in before the camera stops.
  const over = last - ms * 0.9
  if (over > 0) for (const p of timed) p.at -= over * (p.at / last)

  const speaking: typeof timed = []
  const fits = (p: (typeof timed)[number]) => speaking.every(q => Math.abs(q.at - p.at) >= DWELL_MS && q.name !== p.name)
  for (const p of [...timed.filter(p => p.score != null), ...timed.filter(p => p.score == null)]) {
    if (speaking.length < MAX_SPEAKING && fits(p)) speaking.push(p)
  }
  const speaks = new Set(speaking.map(p => p.id))
  return timed.map(p => ({ id: p.id, at: p.at, speaks: speaks.has(p.id) }))
}
