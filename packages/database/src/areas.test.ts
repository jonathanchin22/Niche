import assert from "node:assert/strict"
import { test } from "node:test"
import { citiesFrom, obviousArea, toAreas, typedCity } from "./areas.ts"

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

test("a far better known place wins without asking", () => {
  const seattle = (importance: number, state: string) => ({ ...hit(importance * 100, "Seattle", 47.6, -122.3, { state, country: "United States" }), importance })
  assert.ok(obviousArea(toAreas([seattle(0.78, "Washington"), seattle(0.35, "Other")]), null))
  assert.equal(obviousArea(toAreas([seattle(0.56, "California"), seattle(0.5, "Scotland")]), null), null)
})

const spot = (city: string, state: string, lat: number, lng: number) => ({ city, state, lat, lng })

test("cities come from our own places: middle of them, biggest first, strays ignored", () => {
  const rows = [
    ...Array.from({ length: 20 }, (_, i) => spot("Irvine", ["CA", "CA", "California", ""][i % 4]!, 33.68 + i / 1000, -117.8 - i / 1000)),
    spot("irvine", "ca", 12, 12), spot("Irvine", "KY", 37.7, -83.97), spot("", "CA", 1, 1), spot("Irvine", "CA", 0, 0),
  ]
  const [first, second, ...rest] = citiesFrom(rows, ["spot", "spots"])
  assert.equal(first!.detail, "CA · 21 spots")
  assert.ok(Math.abs(first!.lat - 33.69) < 0.01 && Math.abs(first!.lng + 117.81) < 0.01)
  assert.equal(second!.detail, "KY · 1 spot")
  assert.equal(rest.length, 0)
})

test("recognises a city typed in full, with or without its state, and nothing less", () => {
  const three = (state: string, lat: number, lng: number) => Array.from({ length: 3 }, () => spot("Irvine", state, lat, lng))
  const cities = citiesFrom([...three("CA", 33.6, -117.8), spot("Irvine", "CA", 33.6, -117.8), ...three("KY", 37, -84)], ["spot", "spots"])
  assert.equal(typedCity(cities, "irvine")?.lat, 33.6)
  assert.equal(typedCity(cities, "Irvine, KY")?.lat, 37)
  assert.equal(typedCity(cities, "irvi"), null)
  assert.equal(typedCity(cities, "irvine, tx"), null)
})

test("one stray shop doesn't decide where a city is", () => {
  assert.equal(typedCity(citiesFrom([spot("Paris", "TX", 33.6, -95.5)], ["spot", "spots"]), "paris"), null)
})
