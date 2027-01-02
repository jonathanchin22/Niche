import assert from "node:assert/strict"
import { test } from "node:test"
import { importTs } from "../../../scripts/lib/import-ts.mjs"

const { byScore } = await importTs(new URL("../src/ranking.ts", import.meta.url).pathname)
const { parseBounds, parseLatLng, cellFor, countryOf, overpassFailed, toImportRow } = await importTs(new URL("../src/catalog.ts", import.meta.url).pathname)

test("a ranking is the scores, best first, newer first on a tie", () => {
  const cups = [
    { id: "a", score: 7.8, created_at: "2026-01-01T00:00:00Z" },
    { id: "b", score: "9.2", created_at: "2026-01-02T00:00:00Z" },
    { id: "c", score: 8.5, created_at: "2026-01-03T00:00:00Z" },
    { id: "d", score: 8.5, created_at: "2026-02-01T00:00:00Z" },
  ]
  assert.deepEqual([...cups].sort(byScore).map(c => c.id), ["b", "d", "c", "a"])
})

test("a ranking ignores any old head-to-head order", () => {
  const cups = [{ id: "a", score: 6, personal_rank: 100 }, { id: "b", score: 9, personal_rank: 1 }]
  assert.deepEqual([...cups].sort(byScore).map(c => c.id), ["b", "a"])
})

test("bounds from the map: west,south,east,north, and nothing malformed", () => {
  assert.deepEqual(parseBounds("-117.9,33.6,-117.7,33.8"), { west: -117.9, south: 33.6, east: -117.7, north: 33.8 })
  for (const bad of [null, "", "1,2,3", "a,b,c,d", "-117.7,33.6,-117.9,33.8", "-117.9,33.8,-117.7,33.6", "-190,0,10,1", "0,-91,1,1"]) {
    assert.equal(parseBounds(bad), null, String(bad))
  }
})

test("a point from the client: lat,lng within range", () => {
  assert.deepEqual(parseLatLng("33.68,-117.82"), { lat: 33.68, lng: -117.82 })
  for (const bad of [null, "", "33.68", "x,y", "91,0", "0,181"]) assert.equal(parseLatLng(bad), null, String(bad))
})

test("a cell is 0.02 degrees on a side", () => {
  assert.equal(cellFor({ lat: 33.6846, lng: -117.8265 }), "1684:-5892")
})

test("a seeded place is in the country Overpass says, or none, never an assumed one", () => {
  const cafe = { type: "node", id: 1, lat: 43.2, lon: -79.27, tags: { name: "Balzac's", amenity: "cafe" } }
  const canada = { type: "area", id: 3601428125, tags: { admin_level: "2", "ISO3166-1": "CA", name: "Canada" } }
  assert.equal(countryOf([cafe, canada]), "CA")
  assert.equal(countryOf([cafe]), "")
  assert.equal(toImportRow("cafe", cafe, "CA").country, "CA")
  assert.equal(toImportRow("cafe", canada, "CA"), null)
})

test("an Overpass answer cut short by a timeout counts as failed", () => {
  assert.ok(overpassFailed({ remark: "runtime error: Query timed out" }))
  assert.equal(overpassFailed({}), false)
})
