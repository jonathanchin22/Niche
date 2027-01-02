// ─── Place catalog: seed real cafés by area, classify them, list them ────────
// Server-side counterpart to nearby.ts. The first visit to a ~2 km grid cell
// imports that area's cafés (or bubble tea shops) from OpenStreetMap through
// import_osm_places (migration 012); after that, places_near() answers from
// our own database, reviewed or not. Rule-based classification happens here;
// scripts/classify-places.mjs can later refine it with a model.

import type { AppId } from "@niche/shared-types"
import { BOBA_NAMES, distanceMetres, overpassSeedQuery, type LatLng, type NearbyKind } from "./nearby"

type SupabaseClient = any // eslint-disable-line @typescript-eslint/no-explicit-any

export type PlaceKind = "specialty" | "chain" | "casual" | "other"

export interface OsmElement {
  type: string
  id: number
  lat?: number
  lon?: number
  center?: { lat: number; lon: number }
  tags?: Record<string, string>
}

export interface Classification { relevant: boolean; kind: PlaceKind; descriptors: string[] }

export interface CatalogPlace {
  id: string
  name: string
  address: string
  city: string
  lat: number
  lng: number
  google_place_id: string | null
  cover_image_url: string | null
  avg_score: number | null
  review_count: number
  kind: PlaceKind | null
  descriptors: string[]
  distance_m: number
}

const COFFEE_CHAINS = /^(starbucks|peet'?s|dunkin|tim hortons|costa|caribou|dutch bros|the coffee bean|coffee bean & tea leaf|pret|mcdonald'?s|mccaf[eé]|panera|biggby|scooter'?s|second cup|gloria jean'?s|krispy kreme|philz|blue bottle|la colombe|joe & the juice|black rifle|7 brew|human bean|ziggi'?s|paris baguette|85°c|tous les jours|java city|capital one caf|nordstrom|corner bakery|einstein bros|seattle'?s best|tully'?s|country style|coffee time|(a\.? ?l\.? )?van houtte|robin'?s donuts|blenz|waves coffee|good earth coffee)/i
export const BOBA_CHAINS = /^(gong ?cha|chatime|kung ?fu tea|sharetea|coco (fresh|bubble|tea)|lollicup|tastea|omomo|bambu|macu|ding tea|bober tea|tiger ?sugar|7 ?leaves|happy ?lemon|boba guys|yi ?fang|the alley|heytea|chagee|xing ?fu tang|presotea|machi machi|tp ?tea|wushiland|ten ren|quickly|lollicup|boba time|it'?s boba time|sunright|teaspoon|feng cha|molly ?tea|kung fu tea)/i
const SPECIALTY_HINTS = /roast|torr[eé]f|br[uû]lerie|espresso|brew bar|coffee bar|coffee co|coffee lab|coffee works|single origin|pour ?over/i
// Dessert, juice and bowl shops that OSM often tags as cafés. A coffee word in the name overrides this.
const NOT_COFFEE_NAMES = /funnel cake|gelato|creamistry|ice cream|smoothie|juice\b|juicery|nutrition|superfood|a[cç]a[ií]|\bbowls?\b|protein|\bch[eè] |macaron|cr[eê]pe|tea room/i
const BOBA_PATTERN = new RegExp(BOBA_NAMES, "i")

/** Rules over OSM tags. Conservative: when unsure, keep the place and call it casual. */
export function classifyOsmPlace(niche: NearbyKind, tags: Record<string, string> = {}): Classification {
  const name = tags.name ?? ""
  const cuisine = (tags.cuisine ?? "").toLowerCase()
  const branded = !!(tags.brand || tags["brand:wikidata"])
  // A restaurant only counts as boba by its cuisine tag or a boba chain name: "The Alley"
  // steakhouses and "Tea House" tea rooms share names with boba shops.
  const restaurant = tags.amenity === "restaurant"
  const nameMatch = restaurant
    ? BOBA_CHAINS.test(name) && (!cuisine || /(^|;)\s*(tea|juice|dessert)\s*(;|$)/.test(cuisine))
    : BOBA_PATTERN.test(name) || BOBA_CHAINS.test(name)
  const isBoba = cuisine.includes("bubble_tea") || nameMatch

  const descriptors: string[] = []
  if (tags.internet_access === "wlan" || tags.internet_access === "yes") descriptors.push("wifi")
  if (tags.outdoor_seating === "yes") descriptors.push("outdoor seating")
  if (tags.takeaway === "only") descriptors.push("to-go only")
  if (tags.drive_through === "yes") descriptors.push("drive-through")
  if (tags["diet:vegan"] === "yes" || tags["diet:vegan"] === "only") descriptors.push("vegan options")
  if (tags.craft === "roaster" || /roast/i.test(name)) descriptors.push("roaster")

  if (niche === "boba") {
    const relevant = isBoba
    const kind: PlaceKind = !relevant ? "other" : branded || BOBA_CHAINS.test(name) ? "chain" : "casual"
    return { relevant, kind, descriptors }
  }

  // Coffee: bubble tea shops, ice cream parlours and cake shops tagged "cafe" aren't coffee places.
  const notCoffee = isBoba || /ice_cream|frozen_yogurt|bubble_tea|juice/.test(cuisine) || tags.shop === "bakery" ||
    (NOT_COFFEE_NAMES.test(name) && !/coffee|espresso|roast|joe & the juice/i.test(name))
  if (notCoffee) return { relevant: false, kind: "other", descriptors }
  if (branded || COFFEE_CHAINS.test(name)) return { relevant: true, kind: "chain", descriptors }
  // "coffee_shop" alone isn't enough: bank, church and department-store coffee
  // bars carry it too. The model pass sorts out the independents.
  if (SPECIALTY_HINTS.test(name) || tags.craft === "roaster") {
    return { relevant: true, kind: "specialty", descriptors }
  }
  return { relevant: true, kind: "casual", descriptors }
}

/** ~2.2 km cells: the unit an area is seeded in. */
export function cellFor({ lat, lng }: LatLng) {
  return `${Math.floor(lat / 0.02)}:${Math.floor(lng / 0.02)}`
}

const DEFAULT_OVERPASS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
]

/** Server-side Overpass with a descriptive User-Agent, trying mirrors in turn. Null if all fail. */
export async function fetchOverpassElements(
  niche: NearbyKind,
  at: LatLng,
  radius: number,
  { endpoints = DEFAULT_OVERPASS, userAgent = "NicheApp/1.0 (+https://github.com/jonathanchin22/Niche)", timeoutMs = 12_000 }:
    { endpoints?: string[]; userAgent?: string; timeoutMs?: number } = {}
): Promise<OsmElement[] | null> {
  const query = overpassSeedQuery(niche, at, radius)
  for (const url of endpoints) {
    try {
      const res = await fetch(`${url}?${new URLSearchParams({ data: query })}`, {
        headers: { "User-Agent": userAgent, Accept: "application/json" },
        signal: AbortSignal.timeout(timeoutMs),
      })
      if (!res.ok) continue
      const json = await res.json()
      if (overpassFailed(json)) continue
      return Array.isArray(json.elements) ? json.elements : []
    } catch {
      // try the next mirror
    }
  }
  return null
}

/** Overpass reports running out of time or memory in a remark, on a response that otherwise looks complete. */
export function overpassFailed(json: { remark?: string }) {
  return /error/i.test(json.remark ?? "")
}

/** The country in an overpassSeedQuery() answer, or "" when it has none (at sea, or areas still loading). */
export function countryOf(elements: OsmElement[]): string {
  const code = elements.find(el => el.type === "area" && el.tags?.["admin_level"] === "2")?.tags?.["ISO3166-1"] ?? ""
  return /^[A-Z]{2}$/.test(code) ? code : ""
}

/** An OpenStreetMap feature as import_osm_places() takes it, classified; null without a name or position. */
export function toImportRow(niche: NearbyKind, el: OsmElement, country: string) {
  const t = el.tags ?? {}
  const lat = el.lat ?? el.center?.lat
  const lng = el.lon ?? el.center?.lon
  if (!t.name || lat == null || lng == null) return null
  const c = classifyOsmPlace(niche, t)
  // Keep only the tags worth showing or re-classifying from.
  const keep = ["amenity", "cuisine", "brand", "shop", "craft", "website", "opening_hours", "internet_access",
    "outdoor_seating", "takeaway", "drive_through", "diet:vegan", "addr:street", "addr:housenumber", "addr:city"]
  return {
    osm_id: `osm_${el.type}_${el.id}`,
    name: t.name,
    address: [t["addr:housenumber"], t["addr:street"]].filter(Boolean).join(" "),
    city: t["addr:city"] ?? "",
    state: t["addr:state"] ?? "",
    country,
    lat, lng,
    kind: c.kind,
    relevant: c.relevant,
    descriptors: c.descriptors,
    tags: Object.fromEntries(Object.entries(t).filter(([k]) => keep.includes(k))),
  }
}

const RESEED_AFTER_MS = 30 * 24 * 60 * 60 * 1000

/**
 * Seed the ~2.2 km cell around a point from OpenStreetMap, unless it was
 * seeded (on demand, or by the bulk import) in the last month. Best-effort:
 * false when nothing was fetched.
 */
async function seedCell(
  supabase: SupabaseClient,
  { app_id, niche, at, overpassEndpoints }: { app_id: AppId; niche: NearbyKind; at: LatLng; overpassEndpoints?: string[] }
): Promise<boolean> {
  const cell = cellFor(at)
  const { data: area } = await supabase
    .from("seeded_areas")
    .select("seeded_at")
    .eq("app_id", app_id)
    .eq("cell", cell)
    .maybeSingle()
  if (area && Date.now() - new Date(area.seeded_at).getTime() <= RESEED_AFTER_MS) return false

  const elements = await fetchOverpassElements(niche, at, niche === "cafe" ? 1_500 : 3_000, { endpoints: overpassEndpoints })
  if (!elements) return false
  const country = countryOf(elements)
  const seen = new Set<string>()
  const rows = elements
    .map(el => toImportRow(niche, el, country))
    .filter((r): r is NonNullable<ReturnType<typeof toImportRow>> => !!r && !seen.has(r.osm_id) && !!seen.add(r.osm_id))
  for (let i = 0; i === 0 || i < rows.length; i += 150) {
    const { error } = await supabase.rpc("import_osm_places", { p_app_id: app_id, p_cell: cell, p_places: rows.slice(i, i + 150) })
    if (error) break
  }
  return true
}

/** A longitude/latitude box: what the map is showing. */
export interface Bounds { west: number; south: number; east: number; north: number }

/** Boxes wider than this (about a metro area) aren't seeded on demand. */
const SEED_MAX_SPAN_DEG = 0.06

/** Up to this many places come back for one view. */
export const PLACES_IN_VIEW_LIMIT = 300

/**
 * The places on screen. Reviewed places come first; when a view holds more
 * than `limit`, the rest are an evenly spread sample and `total` says how
 * many there are. A small view of an area nobody has seeded yet (outside the
 * bulk-imported regions) seeds its centre cell from OpenStreetMap first.
 * Distances are measured from `from` when given, else from the view's centre.
 */
export async function getPlacesInBounds(
  supabase: SupabaseClient,
  { app_id, niche, bounds, from, limit = PLACES_IN_VIEW_LIMIT, overpassEndpoints, seed = true }:
    { app_id: AppId; niche: NearbyKind; bounds: Bounds; from?: LatLng | null; limit?: number; overpassEndpoints?: string[]; seed?: boolean }
): Promise<{ places: CatalogPlace[]; total: number; seeded: boolean }> {
  const centre = { lat: (bounds.south + bounds.north) / 2, lng: (bounds.west + bounds.east) / 2 }
  const small = bounds.north - bounds.south <= SEED_MAX_SPAN_DEG && bounds.east - bounds.west <= SEED_MAX_SPAN_DEG
  const seeded = seed && small ? await seedCell(supabase, { app_id, niche, at: centre, overpassEndpoints }) : false

  const { data, error } = await supabase.rpc("places_in_bbox", {
    p_app_id: app_id, p_west: bounds.west, p_south: bounds.south, p_east: bounds.east, p_north: bounds.north, p_limit: limit,
  })
  if (error) throw error
  const rows: any[] = data ?? []
  const origin = from ?? centre
  return {
    seeded,
    total: rows.length > 0 ? Number(rows[0].total_in_view) : 0,
    places: rows.map((p): CatalogPlace => ({
      id: p.id, name: p.name, address: p.address ?? "", city: p.city ?? "", lat: p.lat, lng: p.lng,
      google_place_id: p.google_place_id, cover_image_url: p.cover_image_url,
      avg_score: p.avg_score == null ? null : Number(p.avg_score),
      review_count: Number(p.review_count ?? 0),
      kind: p.kind, descriptors: p.descriptors ?? [],
      distance_m: distanceMetres(origin, p),
    })),
  }
}

/** Parse "lat,lng"; null unless it's a real coordinate. */
export function parseLatLng(raw: string | null): LatLng | null {
  const parts = (raw ?? "").split(",").map(Number)
  if (parts.length !== 2 || parts.some(n => !Number.isFinite(n))) return null
  const [lat, lng] = parts as [number, number]
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null
}

/** Parse "west,south,east,north" (as the map sends it); null unless it's a sane box. */
export function parseBounds(raw: string | null): Bounds | null {
  const parts = (raw ?? "").split(",").map(Number)
  if (parts.length !== 4 || parts.some(n => !Number.isFinite(n))) return null
  const [west, south, east, north] = parts as [number, number, number, number]
  if (south < -90 || north > 90 || west < -180 || east > 180 || south >= north || west >= east) return null
  return { west, south, east, north }
}

/**
 * Relevant places near a point, nearest first — reviewed or not. Seeds the
 * surrounding cell from OpenStreetMap on first visit (or monthly). Seeding is
 * best-effort: if Overpass is down, it lists what the database already has.
 */
export async function getNearbyCatalog(
  supabase: SupabaseClient,
  { app_id, niche, at, radius = 2500, limit = 60, overpassEndpoints }:
    { app_id: AppId; niche: NearbyKind; at: LatLng; radius?: number; limit?: number; overpassEndpoints?: string[] }
): Promise<{ places: CatalogPlace[]; seeded: boolean }> {
  const seeded = await seedCell(supabase, { app_id, niche, at, overpassEndpoints })

  const { data, error } = await supabase.rpc("places_near", {
    p_app_id: app_id, p_lat: at.lat, p_lng: at.lng, p_radius_m: radius, p_limit: limit,
  })
  if (error) throw error
  return {
    seeded,
    places: (data ?? []).map((p: any) => ({
      ...p,
      avg_score: p.avg_score == null ? null : Number(p.avg_score),
      review_count: Number(p.review_count ?? 0),
      descriptors: p.descriptors ?? [],
    })),
  }
}

/**
 * Turn a map search result (not yet in our database) into a place, so it gets
 * a real page. Doesn't mark the area as seeded. Returns the place id.
 */
export async function importFoundPlace(
  supabase: SupabaseClient,
  { app_id, place }: { app_id: AppId; place: { google_place_id: string; name: string; address?: string; city?: string; state?: string; country: string; lat: number; lng: number } }
): Promise<string | null> {
  const { error } = await supabase.rpc("import_osm_places", {
    p_app_id: app_id,
    p_cell: null,
    p_places: [{ osm_id: place.google_place_id, name: place.name, address: place.address ?? "", city: place.city ?? "", state: place.state ?? "", country: place.country, lat: place.lat, lng: place.lng }],
  })
  if (error) throw error
  const { data } = await supabase
    .from("places")
    .select("id")
    .eq("app_id", app_id)
    .eq("google_place_id", place.google_place_id)
    .maybeSingle()
  return data?.id ?? null
}

/** Who logged a place first (for the "first logged by" line). */
export async function getFirstLog(
  supabase: SupabaseClient,
  place_id: string
): Promise<{ username: string; created_at: string } | null> {
  const { data } = await supabase
    .from("reviews")
    .select("created_at, user:profiles!reviews_user_id_fkey(username)")
    .eq("place_id", place_id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle()
  return data?.user?.username ? { username: data.user.username, created_at: data.created_at } : null
}
