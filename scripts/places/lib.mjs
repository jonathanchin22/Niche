// The pure parts of the regional place import (scripts/places/import.mjs):
// which places count, in which region, and how rows are shaped for
// import_places() (migration 015). Classification is the app's own
// (packages/database/src/catalog.ts), so imported places are judged exactly
// like places seeded on demand.

import { importTs } from "../lib/import-ts.mjs"

const catalog = await importTs(new URL("../../packages/database/src/catalog.ts", import.meta.url).pathname)
const nearby = await importTs(new URL("../../packages/database/src/nearby.ts", import.meta.url).pathname)
export const { classifyOsmPlace, toImportRow } = catalog
const { overpassFilters, BOBA_NAMES } = nearby
const { BOBA_CHAINS } = catalog

export const APPS = /** @type {const} */ ({ brew: "cafe", boba: "boba" })

/** Regions the Action can import. A box is west, south, east, north. */
export const REGIONS = {
  // Los Angeles, Orange County, the Inland Empire and San Diego.
  // Cells are marked seeded from 32.6° N: further south, the box takes in the
  // border strip, where on-demand seeding keeps working.
  socal: {
    label: "Southern California",
    box: { west: -119.0, south: 32.5, east: -116.0, north: 34.85 },
    seedBox: { west: -119.0, south: 32.6, east: -116.0, north: 34.85 },
  },
  // Orange County alone (the first region imported, migration 014).
  oc: { label: "Orange County", box: { west: -118.13, south: 33.38, east: -117.41, north: 33.95 } },
}

/**
 * False for points south of the US–Mexico border (Tijuana, Tecate), which a
 * Southern California box takes in. The border runs from the Pacific at
 * 32.534° N, rising about 0.0765° per degree east; that line is within a few
 * hundred metres of the real one as far east as Calexico.
 */
export function inUS(lat, lng) {
  if (lng < -117.13) return true
  return lat >= 32.534 + (lng + 117.13) * 0.0765
}

export const inBox = (box, lat, lng) => lat >= box.south && lat <= box.north && lng >= box.west && lng <= box.east

/** A box cut into tiles of `step` degrees (the last row and column may be smaller). */
export function tiles(box, step) {
  const out = []
  for (let s = box.south; s < box.north; s = +(s + step).toFixed(6)) {
    for (let w = box.west; w < box.east; w = +(w + step).toFixed(6)) {
      out.push({ west: w, south: s, east: Math.min(+(w + step).toFixed(6), box.east), north: Math.min(+(s + step).toFixed(6), box.north) })
    }
  }
  return out
}

/** One Overpass query for every café and bubble tea candidate in a tile, for both apps. */
export function overpassTileQuery(tile) {
  const area = `(${tile.south},${tile.west},${tile.north},${tile.east})`
  return `[out:json][timeout:180];(${overpassFilters("cafe", area)}${overpassFilters("boba", area)});out tags center;`
}

/** Names Overture should also be searched by (any category): boba names and chains. */
export const BOBA_EXPORT_NAMES = `${BOBA_NAMES}|${BOBA_CHAINS.source}`

export const norm = s => (s ?? "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim()
export const titleCase = s => (s ?? "").toLowerCase().replace(/\b\p{L}/gu, c => c.toUpperCase())
export function metres(a, b) {
  const r = 6371000, rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2
  return 2 * r * Math.asin(Math.sqrt(h))
}

/**
 * Drops a place when an earlier one has the same name within `within` metres
 * (one café listed twice). Put the surer listing first.
 */
export function dedupe(places, within = 60) {
  // Neighbours are looked for in the ~2 km grid cells around each place.
  const cell = (la, lo) => `${la}:${lo}`
  const grid = new Map()
  const kept = []
  for (const p of places) {
    const la = Math.floor(p.lat / 0.02)
    const lo = Math.floor(p.lng / 0.02)
    const name = norm(p.name)
    let dupe = false
    for (let dl = -1; dl <= 1 && !dupe; dl++) {
      for (let dg = -1; dg <= 1 && !dupe; dg++) {
        dupe = (grid.get(cell(la + dl, lo + dg)) ?? []).some(k => norm(k.name) === name && metres(k, p) < within)
      }
    }
    if (dupe) continue
    kept.push(p)
    const here = grid.get(cell(la, lo))
    if (here) here.push(p)
    else grid.set(cell(la, lo), [p])
  }
  return kept
}

/** Rows as import_places() takes them. */
export const asRow = p => [p.id, p.name, p.address, p.city, p.state, p.lat, p.lng, p.kind, p.descriptors]

/** OpenStreetMap features → this app's relevant places inside the region. */
export function osmPlaces(app, elements, box) {
  const seen = new Set()
  const places = []
  for (const el of elements) {
    const row = toImportRow(APPS[app], el)
    if (!row || !row.relevant || seen.has(row.osm_id)) continue
    if (!inBox(box, row.lat, row.lng) || !inUS(row.lat, row.lng)) continue
    seen.add(row.osm_id)
    places.push({
      id: row.osm_id, name: row.name.trim().slice(0, 120), address: row.address, city: row.city, state: row.state,
      lat: +Number(row.lat).toFixed(6), lng: +Number(row.lng).toFixed(6), kind: row.kind, descriptors: row.descriptors,
    })
  }
  return dedupe(places.sort((a, b) => a.id.localeCompare(b.id)))
}

// ─── Overture ────────────────────────────────────────────────────────────────

export const MIN_CONFIDENCE = 0.6
const COFFEE = new Set(["coffee_shop", "cafe", "coffee_roastery", "espresso_bar"])
// Overture's café categories are noisy (diners, a laundromat, a jeans shop…).
// Coffee places need a coffee word in the name, or be a very confident
// coffee_shop/roastery listing, or a known chain (the classifier's call).
const COFFEE_WORDS = /coff|koff|\bcaf|kafe|caff|espresso|roast|brew|bean|java|latte|kopi|grind|barista|perk|cuppa|\bcup\b|\bmugs?\b|drip|c[aà] ?ph[eê]|matcha/i
const NOT_A_CAFE = /hard rock|mimi'?s caf|eat chow|urbane caf|blueberry hill|^warner$|diner|grill|chicken|burger|pizza|taco|barber|laund|jeans|fajas|cowork|dining services|mcdonald|farmer bros|coffee service|international|catering|market\b/i

/**
 * An Overture place as the OSM tags the classifier understands, or null when
 * it can't be this app's kind of place. For boba, any category counts if the
 * name says boba (tea shops listed as juice bars, dessert shops or
 * restaurants); restaurants are held to the classifier's stricter rule.
 */
export function overtureTags(p, app) {
  const tags = { name: p.name, amenity: /restaurant/.test(p.category ?? "") ? "restaurant" : "cafe" }
  if (p.brand) tags.brand = p.brand
  if (p.category === "coffee_roastery") tags.craft = "roaster"
  if (p.category === "bubble_tea_shop" || (p.alternates ?? []).includes("bubble_tea_shop")) tags.cuisine = "bubble_tea"
  if (app === "brew" && !COFFEE.has(p.category)) return null
  return tags
}

/** Overture places → this app's relevant places inside the region, surest listing first. */
export function overturePlaces(app, all, box) {
  const places = []
  const usable = all
    .filter(p => p.name && p.confidence >= MIN_CONFIDENCE && p.operating_status !== "permanently_closed")
    .filter(p => (p.country ?? "US") === "US" && inBox(box, Number(p.lat), Number(p.lng)) && inUS(Number(p.lat), Number(p.lng)))
    .sort((a, b) => b.confidence - a.confidence || String(a.id).localeCompare(String(b.id)))
  for (const p of usable) {
    const tags = overtureTags(p, app)
    if (!tags) continue
    const c = classifyOsmPlace(APPS[app], tags)
    if (!c.relevant) continue
    if (app === "brew" && NOT_A_CAFE.test(p.name)) continue
    if (app === "brew" && c.kind !== "chain") {
      const sure = ["coffee_shop", "coffee_roastery"].includes(p.category) && p.confidence >= 0.95
      if (!COFFEE_WORDS.test(p.name) && !sure) continue
    }
    places.push({
      id: `ovm_${p.id}`,
      name: p.name.trim().slice(0, 120),
      address: (p.address ?? "").trim(),
      city: titleCase(p.city),
      state: p.state ?? "",
      lat: +Number(p.lat).toFixed(6),
      lng: +Number(p.lng).toFixed(6),
      kind: c.kind,
      descriptors: c.descriptors,
    })
  }
  return dedupe(places)
}

/** Which Overture listings say a place has closed for good, and which say it's open, as our ids. Listings that don't say are left out. */
export function closures(all) {
  const ids = status => all.filter(p => p.operating_status === status).map(p => `ovm_${p.id}`)
  return { closed: ids("permanently_closed"), open: ids("open") }
}

/** Split into batches of at most `size` (import_places() takes 500 at most). */
export function batches(rows, size = 250) {
  const out = []
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size))
  return out
}
