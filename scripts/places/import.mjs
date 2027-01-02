#!/usr/bin/env node
// Import every café (brew) and bubble tea shop (boba) in a state, a province
// or a whole country from OpenStreetMap and Overture Maps. Run by
// .github/workflows/import-places.yml; safe to re-run (places already in the
// catalog are kept, and a café both sources list is added once).
//
//   python3 scripts/overture/export.py --release latest --countries CA \
//     --names "$(node scripts/places/import.mjs --print-boba-names)" --out overture.json
//   node scripts/places/import.mjs --region CA-ON --overture overture.json [--dry-run] [--out places-out]
//
// --region takes US, CA, one code (US-CA, CA-ON) or several with commas.
// Writing needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. With --dry-run it
// only fetches, classifies and writes the batches and summary.json to --out.

import { mkdirSync, readFileSync, writeFileSync, appendFileSync } from "node:fs"
import { join } from "node:path"
import { parseArgs } from "node:util"
import {
  APPS, BOBA_EXPORT_NAMES, asRow, batches, cellCounts, closures, osmPlaces, overpassRegionQuery, overturePlaces, parseRegion, regionFeatures,
} from "./lib.mjs"

const { values: args } = parseArgs({
  options: {
    region: { type: "string" },
    overture: { type: "string" },
    osm: { type: "string" },
    out: { type: "string", default: "places-out" },
    "dry-run": { type: "boolean", default: false },
    "print-boba-names": { type: "boolean", default: false },
    "print-countries": { type: "boolean", default: false },
  },
})

if (args["print-boba-names"]) { console.log(BOBA_EXPORT_NAMES); process.exit(0) }
const regions = parseRegion(args.region ?? "")
if (args["print-countries"]) { console.log([...new Set(regions.map(r => r.country))].join(",")); process.exit(0) }

const OVERPASS = (process.env.OVERPASS_URLS ?? "https://overpass-api.de/api/interpreter,https://overpass.private.coffee/api/interpreter").split(",")
const USER_AGENT = "NicheApp/1.0 place import (+https://github.com/jonathanchin22/Niche)"
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function fetchRegion(region) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const url = OVERPASS[attempt % OVERPASS.length]
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "User-Agent": USER_AGENT, "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
        body: new URLSearchParams({ data: overpassRegionQuery(region) }),
        signal: AbortSignal.timeout(660_000),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return regionFeatures(await res.json(), region)
    } catch (e) {
      console.warn(`${region.country}-${region.state} via ${url}: ${e.message}`)
      await sleep(15_000 * (attempt + 1))
    }
  }
  return null
}

/** Every OpenStreetMap candidate, one state or province at a time; `failed` lists those no mirror answered in full. */
async function fetchOsm() {
  const elements = []
  const failed = []
  for (const region of regions) {
    const found = await fetchRegion(region)
    if (found) for (const el of found) elements.push(el)
    else failed.push(`${region.country}-${region.state}`)
    console.log(`OpenStreetMap ${region.country}-${region.state}: ${found ? `${found.length} features` : "failed"}`)
    await sleep(5_000)
  }
  return { elements, failed }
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
// --osm: a saved run's osm.json.
const osm = args.osm ? { elements: JSON.parse(readFileSync(args.osm, "utf8")), failed: [] } : await fetchOsm()
if (!args.osm) writeFileSync(join(args.out, "osm.json"), JSON.stringify(osm.elements))
const overture = args.overture ? JSON.parse(readFileSync(args.overture, "utf8")) : []
if (!args.overture) console.warn("no --overture export given: importing OpenStreetMap only")

// Places already imported from Overture that it now lists as closed for good, or open after all.
const listings = closures(overture)
let statusChanged = 0
if (!dryRun) {
  for (const ids of batches(listings.closed, 2000)) statusChanged += await rpc("sync_listed_closed", { p_closed: ids, p_open: [] })
  for (const ids of batches(listings.open, 2000)) statusChanged += await rpc("sync_listed_closed", { p_closed: [], p_open: ids })
}
console.log(`${listings.closed.length} listed as closed; ${statusChanged} of ours changed`)

const summary = { region: args.region, osmFailed: osm.failed, statusChanged, apps: {} }
for (const app of Object.keys(APPS)) {
  const fromOsm = osmPlaces(app, osm.elements)
  const fromOverture = overturePlaces(app, overture, regions)
  const result = { osm: fromOsm.length, overture: fromOverture.length, added: 0, already_imported: 0, duplicates: 0, invalid: 0, renamed: 0, held: [] }
  // OpenStreetMap first: a café both list keeps its OpenStreetMap entry.
  const all = [...batches(fromOsm.map(asRow)), ...batches(fromOverture.map(asRow))]
  all.forEach((rows, i) => writeFileSync(join(args.out, `${app}-${String(i + 1).padStart(3, "0")}.json`), JSON.stringify(rows)))
  if (!dryRun) {
    for (const rows of all) {
      const r = await rpc("import_places", { p_app_id: app, p_rows: rows })
      for (const k of ["added", "already_imported", "duplicates", "invalid", "renamed"]) result[k] += r[k] ?? 0
      result.held.push(...(r.held ?? []))
    }
    // Only a complete OpenStreetMap pass may stop on-demand seeding.
    if (osm.failed.length === 0) {
      result.cellsMarkedSeeded = 0
      for (const cells of batches(Object.entries(cellCounts(fromOsm)), 5000)) {
        result.cellsMarkedSeeded += await rpc("mark_cells_seeded", { p_app_id: app, p_cells: Object.fromEntries(cells) })
      }
    }
  }
  summary.apps[app] = result
}

writeFileSync(join(args.out, "summary.json"), JSON.stringify(summary, null, 2))
console.log(JSON.stringify(summary, null, 2))
if (process.env.GITHUB_STEP_SUMMARY) {
  const lines = [`### ${dryRun ? "Dry run: " : ""}${args.region}`, "", "| app | from OSM | from Overture | added | already in | duplicates | renamed | cells marked |", "|---|---|---|---|---|---|---|---|"]
  for (const [app, r] of Object.entries(summary.apps)) {
    lines.push(`| ${app} | ${r.osm} | ${r.overture} | ${r.added} | ${r.already_imported} | ${r.duplicates} | ${r.renamed} | ${r.cellsMarkedSeeded ?? "—"} |`)
  }
  const held = Object.entries(summary.apps).flatMap(([app, r]) => r.held.map(h => `- ${app}: ${h.was} → ${h.now} (\`${h.id}\`)`))
  if (held.length) lines.push("", "**Left alone: people reviewed or saved these, and the map now has a different name.** A rebrand, or a new shop?", "", ...held)
  if (osm.failed.length) lines.push("", `**OpenStreetMap failed for ${osm.failed.join(", ")}**: nothing was marked seeded; run again.`)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n")
}
if (osm.failed.length) process.exit(1)
