import { test } from "node:test"
import assert from "node:assert/strict"
import { commonGround, friendPicks, readSweetSpot, type SweetSpotCup } from "./sweetSpot.ts"

const TEASPOON = { id: "p1", name: "Teaspoon", google_place_id: "osm_1" }
const TPUMPS = { id: "p2", name: "Tpumps", google_place_id: "osm_2" }
const YIFANG = { id: "p3", name: "Yi Fang", google_place_id: "osm_3" }
const HOME = { id: "ph", name: "Made at home", google_place_id: "boba_home" }

let n = 0
function sip(
  score: number,
  { sugar, ice, drink, toppings = [], place = TEASPOON, user = "me" }:
    { sugar?: number; ice?: string; drink?: string; toppings?: string[]; place?: typeof TEASPOON; user?: string } = {},
): SweetSpotCup {
  n++
  return {
    id: `c${n}`, user_id: user, place_id: place.id, score, category: drink ?? null, item_name: drink ?? null, toppings,
    taste_attributes: { ...(sugar != null ? { sugar_level: sugar } : {}), ...(ice ? { ice_level: ice } : {}), ...(drink ? { drink_type: drink } : {}) },
    place, created_at: new Date(Date.UTC(2026, 0, n)).toISOString(),
  }
}

test("too few sips: not ready, says how many more, no order or summary", () => {
  const s = readSweetSpot([sip(8, { sugar: 50 })])
  assert.equal(s.ready, false)
  assert.equal(s.toReady, 2)
  assert.equal(s.order, null)
  assert.equal(s.summary, null)
  assert.equal(s.sugar.nextToTry, null)
})

test("no sips at all doesn't throw", () => {
  const s = readSweetSpot([])
  assert.equal(s.sips, 0)
  assert.equal(s.avg, 0)
  assert.equal(s.sugar.steps.length, 5)
  assert.equal(s.ice.steps.length, 4)
  assert.equal(s.goTo, null)
})

test("finds the sugar level that scores best, not just the one ordered most", () => {
  const s = readSweetSpot([
    sip(6, { sugar: 100 }), sip(6.5, { sugar: 100 }), sip(6, { sugar: 100 }),
    sip(9, { sugar: 50 }), sip(8.6, { sugar: 50 }),
  ])
  assert.equal(s.sugar.usual, 100)
  assert.equal(s.sugar.best, 50)
  assert.equal(s.sugar.recorded, 5)
  const fifty = s.sugar.steps.find(b => b.key === 50)!
  assert.equal(fifty.count, 2)
  assert.equal(fifty.avg, 8.8)
  assert.ok(fifty.lift > 0)
  // The order uses the best-scoring level.
  assert.equal(s.order?.sugar, 50)
})

test("a single great sip isn't called a sweet spot", () => {
  const s = readSweetSpot([sip(6, { sugar: 75 }), sip(6, { sugar: 75 }), sip(10, { sugar: 25 })])
  assert.equal(s.sugar.best, null)
  assert.equal(s.sugar.usual, 75)
})

test("suggests the untried step next to the sweet spot, away from the side that scores worse", () => {
  const s = readSweetSpot([
    sip(9, { sugar: 50 }), sip(9, { sugar: 50 }),
    sip(6, { sugar: 75 }), sip(6, { sugar: 75 }),
  ])
  assert.equal(s.sugar.best, 50)
  assert.equal(s.sugar.nextToTry, 25)
})

test("no suggestion when both neighbours have been tried", () => {
  const s = readSweetSpot([sip(6, { sugar: 25 }), sip(9, { sugar: 50 }), sip(9, { sugar: 50 }), sip(6, { sugar: 75 })])
  assert.equal(s.sugar.nextToTry, null)
})

test("toppings that lift and drag scores, measured against every sip", () => {
  const s = readSweetSpot([
    sip(9, { toppings: ["tiger pearls"] }), sip(9.2, { toppings: ["tiger pearls"] }),
    sip(5, { toppings: ["lychee jelly"] }), sip(5.4, { toppings: ["lychee jelly"] }),
    sip(7.5), sip(7.5, { toppings: ["no topping"] }),
  ])
  assert.deepEqual(s.toppings.keepers.map(b => b.key), ["tiger pearls"])
  assert.deepEqual(s.toppings.skips.map(b => b.key), ["lychee jelly"])
  assert.ok(!s.toppings.all.some(b => b.key === "no topping"))
  assert.deepEqual(s.order?.toppings, ["tiger pearls"])
})

test("go-to shop ignores tea made at home and needs two visits", () => {
  const s = readSweetSpot([sip(8, { place: HOME }), sip(8, { place: HOME }), sip(8, { place: HOME }), sip(7, { place: TPUMPS })])
  assert.equal(s.goTo, null)
  const t = readSweetSpot([sip(8, { place: TPUMPS }), sip(9, { place: TPUMPS }), sip(7, { place: YIFANG })])
  assert.equal(t.goTo?.name, "Tpumps")
  assert.equal(t.goTo?.avg, 8.5)
})

test("summary reads like a person, from what was logged", () => {
  const s = readSweetSpot([
    sip(9, { sugar: 50, ice: "less", drink: "brown sugar", toppings: ["tiger pearls"] }),
    sip(9, { sugar: 50, ice: "less", drink: "brown sugar", toppings: ["tiger pearls"] }),
    sip(6, { sugar: 100, ice: "regular", drink: "fruit tea" }),
    sip(6, { sugar: 100, ice: "regular", drink: "fruit tea" }),
  ])
  assert.equal(s.summary, "Half sweet, light ice and all about the tiger pearls — a brown sugar person at heart.")
  assert.deepEqual(s.order, { drink: "brown sugar", sugar: 50, ice: "less", toppings: ["tiger pearls"] })
})

test("sugar stored as a string still reads, and nonsense levels are ignored", () => {
  const odd = sip(8)
  odd.taste_attributes = { sugar_level: "50" }
  const junk = sip(8)
  junk.taste_attributes = { sugar_level: 42, ice_level: "lots" }
  const s = readSweetSpot([odd, junk, sip(8)])
  assert.equal(s.sugar.recorded, 1)
  assert.equal(s.ice.recorded, 0)
  assert.equal(s.sugar.usual, 50)
})

test("friend picks: good sips that fit, at shops you haven't tried, one per shop", () => {
  const mine = readSweetSpot([
    sip(9, { sugar: 50, drink: "milk tea", place: TEASPOON }),
    sip(9, { sugar: 50, drink: "milk tea", place: TEASPOON }),
    sip(6, { sugar: 100, drink: "fruit tea", place: TEASPOON }),
  ])
  const picks = friendPicks(mine, [
    sip(9.1, { sugar: 50, drink: "milk tea", place: TPUMPS, user: "priya" }),
    sip(8.5, { sugar: 25, place: TPUMPS, user: "priya" }),
    sip(9.5, { sugar: 50, place: TEASPOON, user: "priya" }), // already tried
    sip(7, { sugar: 50, place: YIFANG, user: "sam" }), // not good enough
    sip(9, { sugar: 100, drink: "fruit tea", place: YIFANG, user: "sam" }), // doesn't fit
    sip(9.4, { sugar: 50, place: HOME, user: "sam" }), // home
  ], { triedPlaceIds: [TEASPOON.id] })
  assert.equal(picks.length, 1)
  assert.equal(picks[0]?.cup.place_id, TPUMPS.id)
  assert.deepEqual(picks[0]?.reasons, ["50% sugar, like you", "milk tea, your favourite"])
})

test("no friend picks before the read is ready", () => {
  const mine = readSweetSpot([sip(9, { sugar: 50 })])
  assert.deepEqual(friendPicks(mine, [sip(9.5, { sugar: 50, place: TPUMPS })], { triedPlaceIds: [] }), [])
})

test("common ground between two sweet spots", () => {
  const me = readSweetSpot([
    sip(9, { sugar: 25, ice: "less", toppings: ["grass jelly"] }),
    sip(9, { sugar: 25, ice: "less", toppings: ["grass jelly"] }),
    sip(6, { sugar: 25, ice: "less" }),
  ])
  const them = readSweetSpot([
    sip(9, { sugar: 100, ice: "less", toppings: ["grass jelly"], user: "p" }),
    sip(9, { sugar: 100, ice: "less", toppings: ["grass jelly"], user: "p" }),
    sip(6, { sugar: 100, ice: "less", user: "p" }),
  ])
  assert.deepEqual(commonGround(me, them), [
    "they like it a lot sweeter than you",
    "you both take light ice",
    "you both add grass jelly",
  ])
  assert.deepEqual(commonGround(me, readSweetSpot([])), [])
})
