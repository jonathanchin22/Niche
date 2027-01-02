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
}

interface NominatimHit {
  place_id: number
  name?: string
  display_name: string
  lat: string
  lon: string
  /** [south, north, west, east] */
  boundingbox?: string[]
  address?: Record<string, string>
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
    areas.set(key, { key, name, detail, lat, lng, bounds: boxed ? { west: w!, south: s!, east: e!, north: n! } : { west: lng, south: lat, east: lng, north: lat } })
  }
  return [...areas.values()]
}

/**
 * Areas matching what someone typed, favouring ones near `near`. Call it when
 * they ask to go there, not on every keystroke: the service (OpenStreetMap's
 * Nominatim) is shared and doesn't allow search-as-you-type. Throws if it
 * can't be reached; returns [] if there's no such place.
 */
export async function findAreas(query: string, near: LatLng | null, { signal }: { signal?: AbortSignal } = {}): Promise<Area[]> {
  const params = new URLSearchParams({ q: query, format: "jsonv2", addressdetails: "1", limit: "6", layer: "address" })
  if (near) params.set("viewbox", [near.lng - 2.5, near.lat + 2.5, near.lng + 2.5, near.lat - 2.5].join(","))
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, { signal })
  if (!res.ok) throw new Error(`area search failed: ${res.status}`)
  return toAreas(await res.json())
}

/** The one they surely meant: the only match, or the first if it's in their part of the world. Otherwise null: ask. */
export function obviousArea(areas: readonly Area[], near: LatLng | null): Area | null {
  const [first, second] = areas
  if (!first) return null
  if (!second) return first
  return near && Math.abs(first.lat - near.lat) < 2.5 && Math.abs(first.lng - near.lng) < 2.5 ? first : null
}
