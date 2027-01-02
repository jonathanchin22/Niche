// The pure parts of the regional place import (scripts/places/import.mjs):
// which places count, in which region, and how rows are shaped for
// import_places() (migration 019). Classification is the app's own
// (packages/database/src/catalog.ts), so imported places are judged exactly
// like places seeded on demand.

import { importTs } from "../lib/import-ts.mjs"

const catalog = await importTs(new URL("../../packages/database/src/catalog.ts", import.meta.url).pathname)
const nearby = await importTs(new URL("../../packages/database/src/nearby.ts", import.meta.url).pathname)
export const { cellFor, classifyOsmPlace, toImportRow } = catalog
const { overpassFilters, BOBA_NAMES } = nearby
const { BOBA_CHAINS, overpassFailed } = catalog

export const APPS = /** @type {const} */ ({ brew: "cafe", boba: "boba" })

/** Every state and province the import covers, by ISO 3166-2 code. */
export const SUBDIVISIONS = {
  CA: ["AB", "BC", "MB", "NB", "NL", "NS", "NT", "NU", "ON", "PE", "QC", "SK", "YT"],
  US: [
    "AK", "AL", "AR", "AZ", "CA", "CO", "CT", "DC", "DE", "FL", "GA", "HI", "IA", "ID", "IL", "IN", "KS", "KY", "LA", "MA", "MD", "ME", "MI", "MN", "MO", "MS",
    "MT", "NC", "ND", "NE", "NH", "NJ", "NM", "NV", "NY", "OH", "OK", "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VA", "VT", "WA", "WI", "WV", "WY",
  ],
}

/**
 * The states and provinces a region name stands for: "US-CA" or "CA-ON" for
 * one, "US" or "CA" for a whole country, or several with commas.
 */
export function parseRegion(name) {
  const found = new Map()
  for (const part of name.toUpperCase().split(",").map(p => p.trim())) {
    const [country, state] = part.split("-")
    const states = Object.hasOwn(SUBDIVISIONS, country) ? SUBDIVISIONS[country] : []
    const chosen = part === country ? states : states.filter(s => part === `${country}-${s}`)
    if (!chosen.length) throw new Error(`unknown region "${part}": use US, CA, or a code such as US-CA or CA-ON`)
    for (const s of chosen) found.set(`${country}-${s}`, { country, state: s })
  }
  return [...found.values()]
}

/**
 * Every café and bubble tea candidate in a state or province, for both apps.
 * The boundary itself is in the answer: without it, an unknown area would look
 * like a place with no cafés.
 */
export function overpassRegionQuery({ country, state }) {
  const area = "(area.region)"
  return `[out:json][timeout:600][maxsize:1073741824];area["ISO3166-2"="${country}-${state}"]->.region;.region out tags;(${overpassFilters("cafe", area)}${overpassFilters("boba", area)});out tags center;`
}

/** The features in an answer to overpassRegionQuery(), marked with where they are. Throws if it's incomplete. */
export function regionFeatures(json, { country, state }) {
  const elements = json.elements ?? []
  if (overpassFailed(json)) throw new Error(json.remark)
  if (!elements.some(el => el.type === "area")) throw new Error(`OpenStreetMap has no boundary for ${country}-${state}`)
  return elements.filter(el => el.type !== "area").map(el => ({ ...el, country, state }))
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
export const asRow = p => [p.id, p.name, p.address, p.city, p.state, p.lat, p.lng, p.kind, p.descriptors, p.country]

/** OpenStreetMap features (from regionFeatures()) → this app's relevant places. */
export function osmPlaces(app, elements) {
  const seen = new Set()
  const places = []
  for (const el of elements) {
    const row = toImportRow(APPS[app], el, el.country)
    if (!row || !row.relevant || seen.has(row.osm_id)) continue
    seen.add(row.osm_id)
    places.push({
      id: row.osm_id, name: row.name.trim().slice(0, 120), address: row.address, city: row.city, state: el.state, country: row.country,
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
const COFFEE_WORDS = /coff|torr[eé]f|br[uû]lerie|koff|\bcaf|kafe|caff|espresso|roast|brew|bean|java|latte|kopi|grind|barista|perk|cuppa|\bcup\b|\bmugs?\b|drip|c[aà] ?ph[eê]|matcha/i
const NOT_A_CAFE = /hard rock|mimi'?s caf|eat chow|urbane caf|blueberry hill|^warner$|diner|grill|chicken|burger|pizza|taco|barber|laund|jeans|fajas|cowork|dining services|mcdonald|farmer bros|coffee service|international|catering|market\b/i

// Any kind of food or drink place may be a boba shop listed loosely; nothing else is, whatever its
// name ("boba" is in Rabobank and Soboba Casino).
const SERVES_DRINKS = /food|beverage|cafe|coffee|tea|dessert|juice|smoothie|ice_cream|yogurt|bakery|donut|restaurant|snack|candy/
// The Alley and Bambu are also bars, steakhouses and burger places.
const NOT_BOBA = /steak|grill|burger|barbecue|bar_and|equipment|supplies/
// Plenty of traditional tea rooms are called a tea house, so that alone isn't a boba name.
const BOBA_NAME = new RegExp(`${BOBA_NAMES.split("|").filter(n => n !== "tea ?house").join("|")}|${BOBA_CHAINS.source}`, "i")

/**
 * An Overture place as the OSM tags the classifier understands, or null when
 * it can't be this app's kind of place. For boba, any food or drink category
 * counts if the name says boba (tea shops listed as juice bars, dessert shops
 * or restaurants); restaurants are held to the classifier's stricter rule.
 */
export function overtureTags(p, app) {
  const tags = { name: p.name, amenity: /restaurant/.test(p.category ?? "") ? "restaurant" : "cafe" }
  if (p.brand) tags.brand = p.brand
  if (p.category === "coffee_roastery") tags.craft = "roaster"
  if (p.category === "bubble_tea_shop" || (p.alternates ?? []).includes("bubble_tea_shop")) tags.cuisine = "bubble_tea"
  if (app === "brew" && !COFFEE.has(p.category)) return null
  if (app === "boba" && !tags.cuisine && !(SERVES_DRINKS.test(p.category ?? "") && !NOT_BOBA.test(p.category) && BOBA_NAME.test(p.name))) return null
  return tags
}

/** An Overture listing's state or province as its bare code: releases have written both "CA" and "US-CA". */
const overtureState = p => (p.state ?? "").toUpperCase().replace(new RegExp(`^${p.country}-`), "")

/**
 * Overture places → this app's relevant places in these states and provinces,
 * surest listing first. A listing with no state counts when its whole country
 * is being imported.
 */
export function overturePlaces(app, all, regions) {
  const places = []
  const wanted = new Set(regions.map(r => `${r.country}-${r.state}`))
  const whole = new Set(Object.keys(SUBDIVISIONS).filter(c => SUBDIVISIONS[c].every(s => wanted.has(`${c}-${s}`))))
  const usable = all
    .filter(p => p.name && p.confidence >= MIN_CONFIDENCE && p.operating_status !== "permanently_closed")
    .filter(p => wanted.has(`${p.country}-${overtureState(p)}`) || (!overtureState(p) && whole.has(p.country)))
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
      state: overtureState(p),
      country: p.country,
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

/** How many of these places are in each map cell, as mark_cells_seeded() takes it. */
export function cellCounts(places) {
  const counts = {}
  for (const p of places) {
    const cell = cellFor(p)
    counts[cell] = (counts[cell] ?? 0) + 1
  }
  return counts
}
