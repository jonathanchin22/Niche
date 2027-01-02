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

/** A city we have places in. */
export interface KnownCity extends Area { places: number }

const middle = (sorted: readonly number[], share = 0.5) => sorted[Math.round((sorted.length - 1) * share)]!
const ascending = (ns: number[]) => ns.sort((a, b) => a - b)
/** Same-named places within this many degrees are one city, whether their state says "CA", "California" or nothing. */
const SAME_CITY_DEG = 0.7

/** Cities made from the places we have in them: where most of them are, most places first. */
export function citiesFrom(rows: readonly PlaceSpot[], noun: [one: string, many: string]): KnownCity[] {
  interface Group { name: string; state: string; lats: number[]; lngs: number[] }
  const byState = new Map<string, Group>()
  for (const r of rows) {
    const name = r.city?.trim()
    const state = r.state?.trim() ?? ""
    const lat = Number(r.lat)
    const lng = Number(r.lng)
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) continue
    const key = `${name}|${state}`.toLowerCase()
    const g = byState.get(key) ?? { name, state, lats: [], lngs: [] }
    g.lats.push(lat)
    g.lngs.push(lng)
    byState.set(key, g)
  }
  const size = (g: Group) => g.lats.length
  const cities: Group[] = []
  for (const g of [...byState.values()].sort((a, b) => size(b) - size(a))) {
    ascending(g.lats)
    ascending(g.lngs)
    const same = cities.find(c => c.name.toLowerCase() === g.name.toLowerCase()
      && Math.abs(middle(c.lats) - middle(g.lats)) < SAME_CITY_DEG && Math.abs(middle(c.lngs) - middle(g.lngs)) < SAME_CITY_DEG)
    if (!same) { cities.push(g); continue }
    same.state ||= g.state
    same.lats = ascending([...same.lats, ...g.lats])
    same.lngs = ascending([...same.lngs, ...g.lngs])
  }
  return cities.sort((a, b) => size(b) - size(a)).map(({ name, state, lats, lngs }) => ({
    key: `known:${name}|${state}`.toLowerCase(), name, places: lats.length,
    detail: [state, `${lats.length} ${lats.length === 1 ? noun[0] : noun[1]}`].filter(Boolean).join(" · "),
    // The middle one, so a mislabelled place far away doesn't pull the map off.
    lat: middle(lats), lng: middle(lngs),
    bounds: { south: middle(lats, 0.1), north: middle(lats, 0.9), west: middle(lngs, 0.1), east: middle(lngs, 0.9) },
  }))
}

/** "irvine, ca" → the city part, and what follows it. */
export const splitQuery = (query: string) => {
  const [city = "", ...rest] = query.toLowerCase().split(",")
  return { city: city.trim(), rest: rest.join(" ").trim() }
}

/** One or two places could just be mislabelled: not enough to say where a city is. */
const ENOUGH_PLACES = 3

/** The known city they typed in full, e.g. "irvine" or "irvine, ca". */
export function typedCity(cities: readonly KnownCity[], query: string): KnownCity | null {
  const { city, rest } = splitQuery(query)
  return cities.find(c => c.places >= ENOUGH_PLACES && c.name.toLowerCase() === city && c.detail.toLowerCase().startsWith(rest)) ?? null
}
