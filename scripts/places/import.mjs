#!/usr/bin/env node
// Import every café (brew) and bubble tea shop (boba) in a region from
// OpenStreetMap and Overture Maps, then mark the region seeded so the app
// stops asking Overpass about it on demand. Run monthly by
// .github/workflows/import-places.yml; safe to re-run (places already in the
// catalog are skipped, and a café both sources list is kept once).
//
//   python3 scripts/overture/export.py --release latest --bbox=<region box> \
//     --names "$(node scripts/places/import.mjs --print-boba-names)" --out overture.json
//   node scripts/places/import.mjs --region socal --overture overture.json [--dry-run] [--out places-out]
//
// Writing needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. With --dry-run it
// only fetches, classifies and writes the batches and summary.json to --out.

import { mkdirSync, readFileSync, writeFileSync, appendFileSync } from "node:fs"
import { join } from "node:path"
import { parseArgs } from "node:util"
import {
  APPS, BOBA_EXPORT_NAMES, REGIONS, asRow, batches, closures, osmPlaces, overpassTileQuery, overturePlaces, tiles,
} from "./lib.mjs"

const { values: args } = parseArgs({
  options: {
    region: { type: "string", default: "socal" },
    overture: { type: "string" },
    osm: { type: "string" },
    out: { type: "string", default: "places-out" },
    "dry-run": { type: "boolean", default: false },
    "print-boba-names": { type: "boolean", default: false },
    "print-box": { type: "boolean", default: false },
  },
})

const region = REGIONS[args.region]
if (!region) {
  console.error(`unknown region "${args.region}"; one of: ${Object.keys(REGIONS).join(", ")}`)
  process.exit(1)
}
if (args["print-boba-names"]) { console.log(BOBA_EXPORT_NAMES); process.exit(0) }
if (args["print-box"]) { const b = region.box; console.log([b.west, b.south, b.east, b.north].join(",")); process.exit(0) }

const OVERPASS = (process.env.OVERPASS_URLS ?? "https://overpass-api.de/api/interpreter,https://overpass.private.coffee/api/interpreter").split(",")
const USER_AGENT = "NicheApp/1.0 place import (+https://github.com/jonathanchin22/Niche)"
const TILE_DEGREES = 0.5
const sleep = ms => new Promise(r => setTimeout(r, ms))

/** Every OpenStreetMap candidate in the region, tile by tile; `failed` counts tiles no mirror answered. */
async function fetchOsm(box) {
  const elements = new Map()
  let failed = 0
  const all = tiles(box, TILE_DEGREES)
  for (const [i, tile] of all.entries()) {
    let ok = false
    for (let attempt = 0; attempt < 3 && !ok; attempt++) {
      const url = OVERPASS[attempt % OVERPASS.length]
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "User-Agent": USER_AGENT, "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
          body: new URLSearchParams({ data: overpassTileQuery(tile) }),
          signal: AbortSignal.timeout(200_000),
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const json = await res.json()
        for (const el of json.elements ?? []) elements.set(`${el.type}/${el.id}`, el)
        ok = true
      } catch (e) {
        console.warn(`tile ${i + 1}/${all.length} via ${url}: ${e.message}`)
        await sleep(10_000 * (attempt + 1))
      }
    }
    if (!ok) failed++
    console.log(`OpenStreetMap tile ${i + 1}/${all.length}: ${elements.size} features so far`)
    await sleep(3_000)
  }
  return { elements: [...elements.values()], failed }
}

async function rpc(name, body) {
  const res = await fetch(`${process.env.SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: {
      apikey: process.env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status} ${await res.text()}`)
  return res.json()
}

const dryRun = args["dry-run"]
if (!dryRun && !(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY)) {
  console.error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are needed to import (or pass --dry-run)")
  process.exit(1)
}

mkdirSync(args.out, { recursive: true })
// --osm: a saved run's osm.json (an array) or an Overpass response ({ elements }).
const saved = args.osm ? JSON.parse(readFileSync(args.osm, "utf8")) : null
const osm = saved ? { elements: Array.isArray(saved) ? saved : saved.elements ?? [], failed: 0 } : await fetchOsm(region.box)
if (!args.osm) writeFileSync(join(args.out, "osm.json"), JSON.stringify(osm.elements))
const overture = args.overture ? JSON.parse(readFileSync(args.overture, "utf8")) : []
if (!args.overture) console.warn("no --overture export given: importing OpenStreetMap only")

// Places already imported from Overture that it now lists as closed for good, or open after all.
const listings = closures(overture)
const statusChanged = !dryRun && overture.length ? await rpc("sync_listed_closed", { p_closed: listings.closed, p_open: listings.open }) : 0
console.log(`${listings.closed.length} listed as closed; ${statusChanged} of ours changed`)

const summary = { region: region.label, osmTilesFailed: osm.failed, statusChanged, apps: {} }
for (const app of Object.keys(APPS)) {
  const fromOsm = osmPlaces(app, osm.elements, region.box)
  const fromOverture = overturePlaces(app, overture, region.box)
  const result = { osm: fromOsm.length, overture: fromOverture.length, added: 0, already_imported: 0, duplicates: 0, adopted: 0, invalid: 0 }
  // OpenStreetMap first: a café both list keeps its OpenStreetMap entry.
  const all = [...batches(fromOsm.map(asRow)), ...batches(fromOverture.map(asRow))]
  all.forEach((rows, i) => writeFileSync(join(args.out, `${app}-${String(i + 1).padStart(3, "0")}.json`), JSON.stringify(rows)))
  if (!dryRun) {
    for (const rows of all) {
      const r = await rpc("import_places", { p_app_id: app, p_rows: rows })
      for (const k of ["added", "already_imported", "duplicates", "adopted", "invalid"]) result[k] += r[k] ?? 0
    }
    // Only a complete OpenStreetMap pass may stop on-demand seeding.
    if (osm.failed === 0) {
      const b = region.seedBox ?? region.box
      result.cellsMarkedSeeded = await rpc("mark_region_seeded", { p_app_id: app, p_west: b.west, p_south: b.south, p_east: b.east, p_north: b.north })
    }
  }
  summary.apps[app] = result
}

writeFileSync(join(args.out, "summary.json"), JSON.stringify(summary, null, 2))
console.log(JSON.stringify(summary, null, 2))
if (process.env.GITHUB_STEP_SUMMARY) {
  const lines = [`### ${dryRun ? "Dry run: " : ""}${region.label}`, "", "| app | from OSM | from Overture | added | already in | duplicates | adopted | cells marked |", "|---|---|---|---|---|---|---|---|"]
  for (const [app, r] of Object.entries(summary.apps)) {
    lines.push(`| ${app} | ${r.osm} | ${r.overture} | ${r.added} | ${r.already_imported} | ${r.duplicates} | ${r.adopted} | ${r.cellsMarkedSeeded ?? "—"} |`)
  }
  if (osm.failed) lines.push("", `**${osm.failed} OpenStreetMap tiles failed**: nothing was marked seeded; run again.`)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n")
}
if (osm.failed) process.exit(1)
