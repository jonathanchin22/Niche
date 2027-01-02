import assert from "node:assert/strict"
import { test } from "node:test"
import {
  BOBA_EXPORT_NAMES, SUBDIVISIONS, asRow, batches, cellCounts, closures, dedupe, osmPlaces, overpassRegionQuery, overturePlaces, parseRegion, regionFeatures,
} from "./lib.mjs"

const CALIFORNIA = parseRegion("US-CA")
const ONTARIO = parseRegion("CA-ON")

test("a region is one state or province, several, or a whole country", () => {
  assert.deepEqual(CALIFORNIA, [{ country: "US", state: "CA" }])
  assert.deepEqual(parseRegion("ca-on, us-ny"), [{ country: "CA", state: "ON" }, { country: "US", state: "NY" }])
  assert.equal(parseRegion("CA").length, 13)
  assert.equal(parseRegion("US").length, 51)
  assert.equal(parseRegion("US,CA,US-CA").length, 64)
  for (const bad of ["", "socal", "MX", "US-ON", "CA-CA", "US-", "US-CA-LA", "constructor"]) assert.throws(() => parseRegion(bad), /unknown region/, bad)
})

test("every state and province code is listed once", () => {
  for (const states of Object.values(SUBDIVISIONS)) {
    assert.equal(new Set(states).size, states.length)
    assert.ok(states.every(s => /^[A-Z]{2}$/.test(s)))
  }
})

test("one Overpass query asks for both apps' candidates inside the boundary, and for the boundary", () => {
  const q = overpassRegionQuery({ country: "CA", state: "ON" })
  assert.match(q, /"ISO3166-2"="CA-ON"/)
  assert.match(q, /\.region out tags;/)
  assert.match(q, /"amenity"="cafe"\]\(area\.region\)/)
  assert.match(q, /bubble_tea/)
})

const node = (id, lat, lon, tags) => ({ type: "node", id, lat, lon, tags })

const boundary = { type: "area", id: 3600068841, tags: { "ISO3166-2": "CA-ON" } }
const located = (elements, [region]) => regionFeatures({ elements: [boundary, ...elements] }, region)

test("OpenStreetMap: each app keeps its own kind of place, in the state it was asked for", () => {
  const els = located([
    node(1, 43.46, -80.52, { name: "Seven Shores", amenity: "cafe" }),
    node(2, 43.47, -80.53, { name: "Tiger Sugar", amenity: "cafe", cuisine: "bubble_tea" }),
    node(5, 43.48, -80.54, { name: "Starbucks", amenity: "cafe", brand: "Starbucks", "addr:state": "Ontario" }),
    node(6, 43.49, -80.55, { amenity: "cafe" }), // no name
  ], ONTARIO)
  const brew = osmPlaces("brew", els)
  assert.deepEqual(brew.map(p => p.name).sort(), ["Seven Shores", "Starbucks"])
  assert.equal(brew.find(p => p.name === "Starbucks").kind, "chain")
  assert.deepEqual(osmPlaces("boba", els).map(p => p.name), ["Tiger Sugar"])
  for (const p of brew) {
    assert.match(p.id, /^osm_(node|way|relation)_\d+$/)
    assert.deepEqual([p.country, p.state], ["CA", "ON"])
  }
})

test("OpenStreetMap: an incomplete answer is an error, not a state with few cafés", () => {
  const [region] = ONTARIO
  assert.throws(() => regionFeatures({ elements: [boundary], remark: "runtime error: Query timed out in \"query\" at line 1" }, region), /timed out/)
  assert.throws(() => regionFeatures({ elements: [] }, region), /no boundary for CA-ON/)
  assert.deepEqual(regionFeatures({ elements: [boundary] }, region), [])
})

test("OpenStreetMap: a way's centre is its position, and the same café twice is kept once", () => {
  const els = located([
    { type: "way", id: 9, center: { lat: 33.6, lon: -117.7 }, tags: { name: "Bean Here Coffee", amenity: "cafe" } },
    node(10, 33.60001, -117.70001, { name: "Bean Here Coffee", amenity: "cafe" }),
    node(10, 33.60001, -117.70001, { name: "Bean Here Coffee", amenity: "cafe" }),
  ], CALIFORNIA)
  assert.equal(osmPlaces("brew", els).length, 1)
  const [way] = osmPlaces("brew", [els[0]])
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
  const names = overturePlaces("boba", all, CALIFORNIA).map(p => p.name).sort()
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
  const names = overturePlaces("brew", all, CALIFORNIA).map(p => p.name).sort()
  assert.deepEqual(names, ["Neighbourhood Spot", "Portola Coffee", "Starbucks"])
})

test("Overture rows are shaped for import_places() and the city is tidied", () => {
  const [p] = overturePlaces("brew", [ovm(1, "Portola Coffee", "coffee_shop")], CALIFORNIA)
  const row = asRow(p)
  assert.equal(row.length, 10)
  assert.equal(row[9], "US")
  assert.match(row[0], /^ovm_[0-9a-f-]{8,64}$/)
  assert.equal(row[3], "Irvine")
  assert.ok(["specialty", "chain", "casual"].includes(row[7]))
})

test("Overture: only the states asked for; a listing with no state needs the whole country", () => {
  const all = [
    ovm(1, "Pilot Coffee", "coffee_shop", { country: "CA", state: "ON" }),
    ovm(2, "Elysian Coffee", "coffee_shop", { country: "CA", state: "BC" }),
    ovm(3, "Nowhere Coffee", "coffee_shop", { country: "CA", state: null }),
    ovm(4, "Portola Coffee", "coffee_shop"),
    ovm(5, "Lost Coffee", "coffee_shop", { country: null, state: "ON" }),
  ]
  const names = regions => overturePlaces("brew", all, regions).map(p => p.name).sort()
  assert.deepEqual(names(ONTARIO), ["Pilot Coffee"])
  assert.deepEqual(names(parseRegion("CA")), ["Elysian Coffee", "Nowhere Coffee", "Pilot Coffee"])
  assert.deepEqual(names(CALIFORNIA), ["Portola Coffee"]) // California, not Canada
})

test("Overture: a state is the same place written CA or US-CA", () => {
  const all = [ovm(1, "Portola Coffee", "coffee_shop", { state: "US-CA" }), ovm(2, "Pilot Coffee", "coffee_shop", { country: "CA", state: "CA-ON" })]
  assert.deepEqual(overturePlaces("brew", all, CALIFORNIA).map(p => [p.name, p.state]), [["Portola Coffee", "CA"]])
  assert.deepEqual(overturePlaces("brew", all, ONTARIO).map(p => [p.name, p.state]), [["Pilot Coffee", "ON"]])
})

test("Overture boba: words that only contain a boba name aren't boba shops", () => {
  const all = [
    ["Tin City Machine", "machine_shop"], ["The Coffee Machine", "coffee_shop"], ["Machino Donuts", "donut_shop"], ["Rabobank", "bank"],
    ["Soboba Casino", "casino"], ["Immaculate Conception Church", "roman_catholic_place_of_worship"], ["Immaculate Bakery", "bakery"],
    ["Balboa Bubbles", "laundromat"], ["Bubbles Cafe", "cafe"], ["Piedmont Tea House", "tea_room"], ["The Alley", "steakhouse"],
    ["Machi Machi", "cafe"], ["Bubble Tea Lab", "dessert_shop"], ["Honeyboba", "tea_room"], ["MACU Tea", "tea_room"], ["Bako Tea House", "bubble_tea_shop"],
  ].map(([name, category], i) => ovm(i % 10, name, category, { id: `1000${String(i).padStart(4, "0")}-0000-0000-0000-000000000000` }))
  assert.deepEqual(overturePlaces("boba", all, CALIFORNIA).map(p => p.name).sort(), ["Bako Tea House", "Bubble Tea Lab", "Honeyboba", "MACU Tea", "Machi Machi"])
})

test("Quebec's coffee words count: torréfacteur and brûlerie", () => {
  const quebec = { country: "CA", state: "QC" }
  const all = [ovm(1, "Torréfaction Saint-Laurent", "cafe", quebec), ovm(2, "Brûlerie du Quai", "cafe", quebec), ovm(3, "Chez Marcel", "cafe", quebec)]
  const found = overturePlaces("brew", all, parseRegion("CA-QC"))
  assert.deepEqual(found.map(p => [p.name, p.kind]).sort(), [["Brûlerie du Quai", "specialty"], ["Torréfaction Saint-Laurent", "specialty"]])
})

test("cells are counted the way the app looks them up", () => {
  assert.deepEqual(cellCounts([{ lat: 33.6846, lng: -117.8265 }, { lat: 33.6847, lng: -117.8266 }, { lat: 43.46, lng: -80.53 }]), { "1684:-5892": 2, "2173:-4027": 1 })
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
