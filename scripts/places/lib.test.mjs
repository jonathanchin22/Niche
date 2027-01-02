import assert from "node:assert/strict"
import { test } from "node:test"
import {
  BOBA_EXPORT_NAMES, REGIONS, asRow, batches, closures, dedupe, inBox, inUS, osmPlaces, overpassTileQuery, overturePlaces, tiles,
} from "./lib.mjs"

const SOCAL = REGIONS.socal.box

test("the border: Tijuana and Tecate are out, San Ysidro, Chula Vista and LA are in", () => {
  assert.equal(inUS(32.5149, -117.0382), false) // Tijuana
  assert.equal(inUS(32.5650, -116.6300), false) // Tecate
  assert.equal(inUS(32.5556, -117.0470), true) // San Ysidro
  assert.equal(inUS(32.6401, -117.0842), true) // Chula Vista
  assert.equal(inUS(34.0522, -118.2437), true) // Los Angeles
  assert.equal(inUS(32.5800, -117.1300), true) // Imperial Beach
})

test("the region takes in LA, OC, the Inland Empire and San Diego", () => {
  for (const [lat, lng] of [[34.0522, -118.2437], [33.6846, -117.8265], [34.1083, -117.2898], [33.9533, -117.3962], [32.7157, -117.1611], [33.4936, -117.1484], [34.4208, -118.5]]) {
    assert.ok(inBox(SOCAL, lat, lng), `${lat},${lng}`)
  }
  assert.equal(inBox(SOCAL, 37.7749, -122.4194), false) // San Francisco
})

test("tiles cover the box exactly once", () => {
  const t = tiles(SOCAL, 0.5)
  assert.equal(t.length, 6 * 5)
  const area = t.reduce((a, x) => a + (x.east - x.west) * (x.north - x.south), 0)
  assert.ok(Math.abs(area - (SOCAL.east - SOCAL.west) * (SOCAL.north - SOCAL.south)) < 1e-9)
  for (const x of t) assert.ok(x.west >= SOCAL.west && x.east <= SOCAL.east && x.south >= SOCAL.south && x.north <= SOCAL.north && x.west < x.east && x.south < x.north)
})

test("one Overpass query asks for both apps' candidates in the tile", () => {
  const q = overpassTileQuery({ west: -118, south: 33.5, east: -117.5, north: 34 })
  assert.match(q, /\(33\.5,-118,34,-117\.5\)/)
  assert.match(q, /"amenity"="cafe"/)
  assert.match(q, /bubble_tea/)
  assert.match(q, /\[out:json\]/)
})

const node = (id, lat, lon, tags) => ({ type: "node", id, lat, lon, tags })

test("OpenStreetMap: each app keeps its own kind of place, inside the region and the US", () => {
  const els = [
    node(1, 33.68, -117.82, { name: "Kéan Coffee", amenity: "cafe" }),
    node(2, 33.69, -117.83, { name: "Tiger Sugar", amenity: "cafe", cuisine: "bubble_tea" }),
    node(3, 32.52, -117.03, { name: "Café Tijuana", amenity: "cafe" }), // Mexico
    node(4, 37.77, -122.41, { name: "Sightglass", amenity: "cafe" }), // outside the region
    node(5, 33.70, -117.84, { name: "Starbucks", amenity: "cafe", brand: "Starbucks" }),
    node(6, 33.71, -117.85, { amenity: "cafe" }), // no name
  ]
  const brew = osmPlaces("brew", els, SOCAL)
  assert.deepEqual(brew.map(p => p.name).sort(), ["Kéan Coffee", "Starbucks"])
  assert.equal(brew.find(p => p.name === "Starbucks").kind, "chain")
  assert.deepEqual(osmPlaces("boba", els, SOCAL).map(p => p.name), ["Tiger Sugar"])
  for (const p of brew) assert.match(p.id, /^osm_(node|way|relation)_\d+$/)
})

test("OpenStreetMap: a way's centre is its position, and the same café twice is kept once", () => {
  const els = [
    { type: "way", id: 9, center: { lat: 33.6, lon: -117.7 }, tags: { name: "Bean Here Coffee", amenity: "cafe" } },
    node(10, 33.60001, -117.70001, { name: "Bean Here Coffee", amenity: "cafe" }),
    node(10, 33.60001, -117.70001, { name: "Bean Here Coffee", amenity: "cafe" }),
  ]
  assert.equal(osmPlaces("brew", els, SOCAL).length, 1)
  const [way] = osmPlaces("brew", [els[0]], SOCAL)
  assert.deepEqual([way.id, way.lat, way.lng], ["osm_way_9", 33.6, -117.7])
})

const ovm = (id, name, category, extra = {}) => ({
  id: `0000000${id}-0000-0000-0000-000000000000`, name, category, alternates: [], confidence: 0.9,
  operating_status: "open", lat: 33.7, lng: -117.9 + id * 0.01, address: "1 Main St", city: "IRVINE", state: "CA", country: "US", ...extra,
})

test("Overture boba: a boba name counts whatever the category; a plain juice bar doesn't", () => {
  const all = [
    ovm(1, "Tiger Sugar", "juice_bar"),
    ovm(2, "Kung Fu Tea", "dessert_shop"),
    ovm(3, "Pressed Juicery", "juice_bar"),
    ovm(4, "Happy Lemon", "bubble_tea_shop"),
    ovm(5, "Mystery Drinks", "bubble_tea_shop"), // category says bubble tea
    ovm(6, "Boba Guys", "cafe", { confidence: 0.3 }), // too unsure
    ovm(7, "Boba Time", "cafe", { country: "MX" }),
    ovm(8, "Sharetea", "cafe", { operating_status: "permanently_closed" }),
  ]
  const names = overturePlaces("boba", all, SOCAL).map(p => p.name).sort()
  assert.deepEqual(names, ["Happy Lemon", "Kung Fu Tea", "Mystery Drinks", "Tiger Sugar"])
})

test("Overture coffee: café categories only, with a coffee word or a chain, and no diners", () => {
  const all = [
    ovm(1, "Portola Coffee", "coffee_shop"),
    ovm(2, "Starbucks", "coffee_shop", { brand: "Starbucks" }),
    ovm(3, "Mimi's Cafe", "cafe"),
    ovm(4, "Coffee Bean Juice Bar", "juice_bar"),
    ovm(5, "Bob's Diner Coffee", "cafe"),
    ovm(6, "Neighbourhood Spot", "coffee_shop", { confidence: 0.97 }),
    ovm(7, "Neighbourhood Place", "coffee_shop", { confidence: 0.8 }),
  ]
  const names = overturePlaces("brew", all, SOCAL).map(p => p.name).sort()
  assert.deepEqual(names, ["Neighbourhood Spot", "Portola Coffee", "Starbucks"])
})

test("Overture rows are shaped for import_places() and the city is tidied", () => {
  const [p] = overturePlaces("brew", [ovm(1, "Portola Coffee", "coffee_shop")], SOCAL)
  const row = asRow(p)
  assert.equal(row.length, 9)
  assert.match(row[0], /^ovm_[0-9a-f-]{8,64}$/)
  assert.equal(row[3], "Irvine")
  assert.ok(["specialty", "chain", "casual"].includes(row[7]))
})

test("dedupe keeps the first of the same name within 60 m, and both when further apart", () => {
  const a = { name: "Cafe X", lat: 33.7, lng: -117.9 }
  const b = { name: "Café X", lat: 33.7002, lng: -117.9 } // ~22 m, same name once normalised
  const c = { name: "Cafe X", lat: 33.71, lng: -117.9 } // ~1.1 km
  assert.deepEqual(dedupe([a, b, c]), [a, c])
})

test("boba names for the Overture export work as a regular expression", () => {
  const re = new RegExp(BOBA_EXPORT_NAMES, "i")
  for (const n of ["kung fu tea", "gong cha", "boba guys", "7 leaves cafe", "it's boba time", "milk tea lab"]) assert.ok(re.test(n), n)
  for (const n of ["starbucks", "pressed juicery"]) assert.equal(re.test(n), false, n)
})

test("batches stay within import_places()'s limit", () => {
  const rows = Array.from({ length: 1201 }, (_, i) => [i])
  const b = batches(rows)
  assert.equal(b.length, 5)
  assert.ok(b.every(x => x.length <= 250))
  assert.equal(b.flat().length, 1201)
})

test("closures: only listings that say so count as closed or open", () => {
  const listing = (id, operating_status) => ({ id, operating_status })
  assert.deepEqual(closures([listing("a", "permanently_closed"), listing("b", "open"), listing("c", null), listing("d", "temporarily_closed")]), { closed: ["ovm_a"], open: ["ovm_b"] })
})
