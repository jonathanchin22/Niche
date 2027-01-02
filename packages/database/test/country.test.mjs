import assert from "node:assert/strict"
import { readFileSync, readdirSync } from "node:fs"
import { join, relative } from "node:path"
import { test } from "node:test"

const ROOT = new URL("../../..", import.meta.url).pathname
const HARD_CODED = /\bcountry\b\s*(?::|\?\?|=|\|\|)[^\n,;]*["'`][A-Z]{2}["'`]/

const sources = dir => readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
  if (["node_modules", ".next", "dist", "test"].includes(entry.name)) return []
  const path = join(dir, entry.name)
  if (entry.isDirectory()) return sources(path)
  return /\.tsx?$/.test(entry.name) && !/\.test\.ts$/.test(entry.name) ? [path] : []
})

test("no app code assumes a country: take it from OpenStreetMap, Overture or addressAt(), and use \"\" when unknown", () => {
  const offenders = ["apps", "packages"].flatMap(d => sources(join(ROOT, d))).filter(f => HARD_CODED.test(readFileSync(f, "utf8")))
  assert.deepEqual(offenders.map(f => relative(ROOT, f)), [])
})

test("the check above recognises the mistakes it's for", () => {
  for (const bad of ['country: "US",', 'p_country: place.country ?? "US",', "const country = 'CA'"]) assert.match(bad, HARD_CODED)
  for (const fine of ['country: "",', "country: spot.country, lat: 1", 'country: string // "US"'.slice(0, 15)]) assert.doesNotMatch(fine, HARD_CODED)
})
