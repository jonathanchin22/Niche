import { test } from "node:test"
import assert from "node:assert/strict"
import { readPalate, suggestFromFriends, withArticle, type PalateCup } from "./palate.ts"

const SIGHTGLASS = { id: "p1", name: "Sightglass", google_place_id: "osm_1" }
const RITUAL = { id: "p2", name: "Ritual", google_place_id: "osm_2" }
const HOME = { id: "ph", name: "Brewed at home", google_place_id: "brew_home" }

let n = 0
function cup(score: number, category: string | null, tags: string[], place: { id: string; name: string; google_place_id: string }, user = "me"): PalateCup {
  n++
  return {
    id: `c${n}`, user_id: user, place_id: place.id, score, category, item_name: category, tags,
    created_at: new Date(Date.UTC(2026, 0, n)).toISOString(), place,
  }
}

test("too few cups: not ready, says how many more, no summary", () => {
  const p = readPalate([cup(8, "latte", [], SIGHTGLASS)])
  assert.equal(p.ready, false)
  assert.equal(p.toReady, 2)
  assert.equal(p.summary, null)
})

test("no cups at all doesn't throw", () => {
  const p = readPalate([])
  assert.equal(p.cups, 0)
  assert.equal(p.scale.avg, 0)
  assert.equal(p.drink, null)
  assert.equal(p.taggedShare, 0)
})

test("reads notes, drink, café and a one-line summary", () => {
  const p = readPalate([
    cup(9.2, "pour over", ["Bright", "fruity"], SIGHTGLASS),
    cup(9.0, "pour over", ["bright", "floral"], SIGHTGLASS),
    cup(7.0, "latte", ["nutty"], RITUAL),
    cup(6.8, "latte", ["nutty", "bright"], RITUAL),
    cup(7.5, "espresso", [], HOME),
  ])
  assert.equal(p.ready, true)
  assert.equal(p.notes[0]?.note, "bright") // case-folded, most tagged
  assert.equal(p.notes[0]?.count, 3)
  assert.equal(p.drink?.drink, "pour over")
  assert.equal(p.cafes[0]?.name, "Sightglass")
  assert.ok(!p.cafes.some(c => c.id === HOME.id), "home isn't a café")
  assert.equal(p.summary, "Bright and nutty — happiest with a pour over, ideally from Sightglass.")
  assert.equal(p.taggedShare, 4 / 5)
  assert.ok(p.home && p.home.homeCups === 1)
})

test("standout note needs two cups and a real lift", () => {
  const p = readPalate([
    cup(9, "pour over", ["fruity"], SIGHTGLASS),
    cup(9, "pour over", ["fruity"], RITUAL),
    cup(6, "latte", ["bold"], RITUAL),
    cup(10, "latte", ["syrupy"], RITUAL), // one cup: never the standout
  ])
  assert.equal(p.standout?.note, "fruity")
})

test("scale: middle half once there are 4+ cups, labels generous and tough scorers", () => {
  const generous = readPalate([9, 9, 8.5, 9.5].map(s => cup(s, "latte", [], RITUAL)))
  assert.equal(generous.scale.style, "generous")
  assert.ok(generous.scale.low <= generous.scale.high)
  const tough = readPalate([5, 6, 6.5].map(s => cup(s, "latte", [], RITUAL)))
  assert.equal(tough.scale.style, "tough")
  assert.equal(tough.scale.low, 5)
  assert.equal(tough.scale.high, 6.5)
})

test("summary without notes or drinks falls back cleanly", () => {
  const p = readPalate([cup(7, null, [], RITUAL), cup(8, null, [], RITUAL), cup(6, null, [], RITUAL)])
  assert.equal(p.summary, null)
  const drinkOnly = readPalate([cup(7, "espresso", [], RITUAL), cup(8, "espresso", [], RITUAL), cup(6, null, [], RITUAL)])
  assert.equal(drinkOnly.summary, "Happiest with an espresso, ideally from Ritual.")
})

test("withArticle", () => {
  assert.equal(withArticle("americano"), "an americano")
  assert.equal(withArticle("cortado"), "a cortado")
})

test("invariants hold for random logs", () => {
  const notes = ["bright", "fruity", "nutty", "bold", "clean"]
  const drinks = ["pour over", "latte", "cortado", null]
  const places = [SIGHTGLASS, RITUAL, HOME]
  let seed = 7
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let run = 0; run < 200; run++) {
    const cups = Array.from({ length: Math.floor(rand() * 12) }, () =>
      cup(Math.round(rand() * 100) / 10, drinks[Math.floor(rand() * drinks.length)]!,
        notes.filter(() => rand() < 0.3), places[Math.floor(rand() * places.length)]!))
    const p = readPalate(cups)
    assert.equal(p.ready, cups.length >= 3)
    assert.ok(p.scale.low <= p.scale.high)
    assert.ok(p.taggedShare >= 0 && p.taggedShare <= 1)
    for (const s of p.notes) assert.ok(s.count >= 1 && s.share <= 1)
    for (let i = 1; i < p.notes.length; i++) assert.ok(p.notes[i - 1]!.count >= p.notes[i]!.count)
    for (let i = 1; i < p.drinks.length; i++) assert.ok(p.drinks[i - 1]!.avg >= p.drinks[i]!.avg)
    assert.ok(p.summary === null || p.summary.endsWith("."))
    assert.ok(!p.cafes.some(c => c.id === HOME.id))
  }
})

test("friends' suggestions: matching, untried, one per café, best first", () => {
  const BLUE = { id: "p3", name: "Blue Bottle", google_place_id: "osm_3" }
  const FOUR = { id: "p4", name: "Four Barrel", google_place_id: "osm_4" }
  const mine = [
    cup(9.2, "pour over", ["fruity"], SIGHTGLASS),
    cup(9.0, "pour over", ["fruity", "floral"], SIGHTGLASS),
    cup(7.0, "latte", ["nutty"], RITUAL),
  ]
  const palate = readPalate(mine)
  const friends = [
    cup(9.4, "pour over", ["fruity"], BLUE, "priya"), // note + drink
    cup(9.1, "latte", ["fruity"], BLUE, "sam"), // same café: dropped
    cup(8.2, "pour over", [], FOUR, "sam"), // drink only
    cup(9.8, "cortado", ["bold"], FOUR, "sam"), // no match
    cup(9.5, "pour over", ["fruity"], SIGHTGLASS, "priya"), // already tried
    cup(7.0, "pour over", ["fruity"], FOUR, "priya"), // too low
    cup(9.9, "pour over", ["fruity"], HOME, "priya"), // home
  ]
  const out = suggestFromFriends(palate, friends, { triedPlaceIds: mine.map(c => c.place_id) })
  assert.deepEqual(out.map(s => [s.cup.place_id, s.cup.user_id]), [["p3", "priya"], ["p4", "sam"]])
  assert.equal(out[0]?.reason, "fruity, like your best cups")
  assert.equal(out[1]?.reason, "a pour over, your drink")
})

test("no suggestions before the palate is ready", () => {
  const palate = readPalate([cup(9, "pour over", ["fruity"], SIGHTGLASS)])
  const friends = [cup(9.5, "pour over", ["fruity"], RITUAL, "priya")]
  assert.deepEqual(suggestFromFriends(palate, friends, { triedPlaceIds: [] }), [])
})
