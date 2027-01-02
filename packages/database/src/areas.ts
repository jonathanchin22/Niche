import type { LatLng } from "./nearby"

/** A city, neighbourhood, street or postcode someone searched for. */
export interface Area {
  key: string
  name: string
  /** "Ontario, Canada" */
  detail: string
  lat: number
  lng: number
  bounds: { west: number; south: number; east: number; north: number }
  /** How well known it is, 0–1, when the service says. */
  importance?: number
}

export interface NominatimHit {
  place_id: number
  name?: string
  display_name: string
  lat: string
  lon: string
  /** [south, north, west, east] */
  boundingbox?: string[]
  address?: Record<string, string>
  importance?: number
}

/** Nominatim's answers as areas: nearest-matching first as it sends them, one per name and region. */
export function toAreas(hits: readonly NominatimHit[]): Area[] {
  const areas = new Map<string, Area>()
  for (const h of hits) {
    const lat = Number(h.lat)
    const lng = Number(h.lon)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue
    const name = h.name || h.display_name.split(",")[0]!.trim()
    const a = h.address ?? {}
    const town = a.city ?? a.town ?? a.village
    const detail = [...new Set([town, a.state ?? a.province, a.country])].filter((x): x is string => !!x && x !== name).join(", ")
    const key = `${name}|${detail}`.toLowerCase()
    if (areas.has(key)) continue
    const [s, n, w, e] = (h.boundingbox ?? []).map(Number)
    const boxed = [s, n, w, e].every(v => Number.isFinite(v))
    areas.set(key, { key, name, detail, lat, lng, importance: h.importance, bounds: boxed ? { west: w!, south: s!, east: e!, north: n! } : { west: lng, south: lat, east: lng, north: lat } })
  }
  return [...areas.values()]
}

/** The one they surely meant: the only match, one in their part of the world, or one far better known than the rest. Otherwise null: ask. */
export function obviousArea(areas: readonly Area[], near: LatLng | null): Area | null {
  const [first, second] = areas
  if (!first) return null
  if (!second) return first
  if (near && Math.abs(first.lat - near.lat) < 2.5 && Math.abs(first.lng - near.lng) < 2.5) return first
  return (first.importance ?? 0) - (second.importance ?? 1) >= 0.1 ? first : null
}

export interface PlaceSpot { city: string | null; state: string | null; lat: number | string; lng: number | string }

/** Cities made from the places we have in them: where most of them are, most places first. */
export function citiesFrom(rows: readonly PlaceSpot[], noun: [one: string, many: string]): Area[] {
  const cities = new Map<string, { name: string; state: string; lats: number[]; lngs: number[] }>()
  // A few places have no state; count them with the state most of that city's places are in.
  const tally = new Map<string, Map<string, number>>()
  for (const r of rows) {
    const city = r.city?.trim().toLowerCase()
    const state = r.state?.trim().toUpperCase()
    if (!city || !state) continue
    const seen = tally.get(city) ?? new Map<string, number>()
    tally.set(city, seen.set(state, (seen.get(state) ?? 0) + 1))
  }
  const usual = (city: string) => [...(tally.get(city.toLowerCase()) ?? [])].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ""
  for (const r of rows) {
    const name = r.city?.trim()
    const lat = Number(r.lat)
    const lng = Number(r.lng)
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) continue
    const state = r.state?.trim().toUpperCase() || usual(name)
    const key = `${name}|${state}`.toLowerCase()
    const c = cities.get(key) ?? { name, state, lats: [], lngs: [] }
    c.lats.push(lat)
    c.lngs.push(lng)
    cities.set(key, c)
  }
  const at = (sorted: number[], share: number) => sorted[Math.round((sorted.length - 1) * share)]!
  return [...cities.entries()]
    .sort(([a, x], [b, y]) => y.lats.length - x.lats.length || (a < b ? -1 : 1))
    .map(([key, c]) => {
      const lats = c.lats.sort((a, b) => a - b)
      const lngs = c.lngs.sort((a, b) => a - b)
      return {
        key: `known:${key}`, name: c.name,
        detail: [c.state, `${lats.length} ${lats.length === 1 ? noun[0] : noun[1]}`].filter(Boolean).join(" · "),
        // The middle one, so a mislabelled place far away doesn't pull the map off.
        lat: at(lats, 0.5), lng: at(lngs, 0.5),
        bounds: { south: at(lats, 0.1), north: at(lats, 0.9), west: at(lngs, 0.1), east: at(lngs, 0.9) },
      }
    })
}

/** "irvine, ca" → the city part, and what follows it. */
export const splitQuery = (query: string) => {
  const [city = "", ...rest] = query.toLowerCase().split(",")
  return { city: city.trim(), rest: rest.join(" ").trim() }
}

/** The known city they typed in full, e.g. "irvine" or "irvine, ca". */
export function typedCity(cities: readonly Area[], query: string): Area | null {
  const { city, rest } = splitQuery(query)
  return cities.find(c => c.name.toLowerCase() === city && c.detail.toLowerCase().startsWith(rest)) ?? null
}
