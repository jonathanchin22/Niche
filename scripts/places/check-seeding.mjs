#!/usr/bin/env node
// Ask the real OpenStreetMap what the app asks when it seeds an area, either
// side of the Niagara River, and check it says which country each is in. Run
// on pull requests that touch the import (.github/workflows/import-places.yml).

import { importTs } from "../lib/import-ts.mjs"

const { countryOf, fetchOverpassElements, toImportRow } = await importTs(new URL("../../packages/database/src/catalog.ts", import.meta.url).pathname)
const POINTS = [
  { where: "St. Catharines, Ontario", at: { lat: 43.1594, lng: -79.2469 }, country: "CA" },
  { where: "Buffalo, New York", at: { lat: 42.9003, lng: -78.8720 }, country: "US" },
]

let wrong = 0
for (const { where, at, country } of POINTS) {
  let elements = null
  for (let attempt = 0; attempt < 4 && !elements; attempt++) {
    if (attempt) await new Promise(r => setTimeout(r, 20_000 * attempt))
    elements = await fetchOverpassElements("cafe", at, 1_500, { timeoutMs: 30_000 })
  }
  const found = elements ? countryOf(elements) : "no answer"
  const cafes = (elements ?? []).filter(el => toImportRow("cafe", el, found)).length
  const ok = found === country && cafes > 0
  if (!ok) wrong++
  console.log(`${ok ? "ok" : "WRONG"}: ${where}: country ${found || "unknown"}, ${cafes} cafés`)
}
process.exit(wrong ? 1 : 0)
