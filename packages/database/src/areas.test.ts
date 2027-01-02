import assert from "node:assert/strict"
import { test } from "node:test"
import { obviousArea, toAreas } from "./areas.ts"

const hit = (id: number, name: string, lat: number, lon: number, address: Record<string, string>) =>
  ({ place_id: id, name, display_name: `${name}, somewhere`, lat: String(lat), lon: String(lon), boundingbox: [lat - 0.1, lat + 0.1, lon - 0.1, lon + 0.1].map(String), address })
const ON = hit(1, "Waterloo", 43.46, -80.52, { city: "Waterloo", state: "Ontario", country: "Canada" })
const IA = hit(2, "Waterloo", 42.5, -92.34, { city: "Waterloo", state: "Iowa", country: "United States" })

test("names the region, and folds a city listed twice into one", () => {
  const areas = toAreas([ON, { ...ON, place_id: 9 }, IA])
  assert.deepEqual(areas.map(a => a.detail), ["Ontario, Canada", "Iowa, United States"])
  assert.deepEqual(areas[0]!.bounds, { south: 43.46 - 0.1, north: 43.46 + 0.1, west: -80.52 - 0.1, east: -80.52 + 0.1 })
})

test("a street says which town it's in, and a hit with no box is a point", () => {
  const [a] = toAreas([{ place_id: 3, name: "", display_name: "King Street North, Waterloo", lat: "43.4", lon: "-80.5", address: { city: "Waterloo", state: "Ontario", country: "Canada" } }])
  assert.equal(a!.name, "King Street North")
  assert.equal(a!.detail, "Waterloo, Ontario, Canada")
  assert.equal(a!.bounds.north, 43.4)
})

test("goes straight there when it's near, or the only one; asks when it isn't clear", () => {
  const areas = toAreas([ON, IA])
  assert.equal(obviousArea(areas, { lat: 43.65, lng: -79.38 })?.detail, "Ontario, Canada")
  assert.equal(obviousArea(areas, { lat: 33.68, lng: -117.83 }), null)
  assert.equal(obviousArea(areas.slice(1), { lat: 33.68, lng: -117.83 })?.detail, "Iowa, United States")
  assert.equal(obviousArea([], null), null)
})
