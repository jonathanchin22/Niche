import { test } from "node:test"
import assert from "node:assert/strict"
import { INTRO_MS, introEase, introReach, metresPerPixel, planIntro, zoomToFit } from "../src/map/intro.ts"
import { crowdedScores } from "../src/map/cluster.ts"
import { rankPlaces } from "../src/home/rank.ts"

const HERE = { lat: 43.47, lng: -80.53 }
const rand = seed => () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
const scatter = (n, seed) => {
  const r = rand(seed)
  return Array.from({ length: n }, (_, i) => ({
    id: `p${i}`, name: `Shop ${i % 9}`, lat: HERE.lat + (r() - 0.5) * 0.06, lng: HERE.lng + (r() - 0.5) * 0.08,
    score: r() < 0.4 ? 5 + r() * 5 : null, quiet: r() < 0.3,
  }))
}
const view = { fromZoom: 16.4, toZoom: 12.8, edgePx: 160 }

test("the camera only ever moves outward, from start to end", () => {
  assert.equal(introEase(0), 0)
  assert.equal(introEase(1), 1)
  for (let t = 0; t < 1; t += 0.01) assert.ok(introEase(Math.min(1, t + 0.01)) >= introEase(t))
})

test("zoomToFit and metresPerPixel agree", () => {
  const z = zoomToFit(HERE.lat, 1800, 170)
  assert.ok(Math.abs(metresPerPixel(HERE.lat, z) * 170 - 1800) < 1e-6)
})

test("for any neighbourhood: landings are in order, inside the animation, and bubbles don't pile up", () => {
  for (let seed = 1; seed <= 200; seed++) {
    const places = scatter(seed % 90, seed)
    const plan = planIntro(places, HERE, view)
    assert.ok(plan.length <= 28)
    assert.equal(new Set(plan.map(p => p.id)).size, plan.length)
    for (let i = 0; i < plan.length; i++) {
      assert.ok(plan[i].at >= 0 && plan[i].at <= INTRO_MS)
      if (i) assert.ok(plan[i].at >= plan[i - 1].at)
    }
    const talk = plan.filter(p => p.speaks)
    assert.ok(talk.length <= 9)
    for (const a of talk) for (const b of talk) if (a !== b) assert.ok(Math.abs(a.at - b.at) >= 300)
    const byId = new Map(places.map(p => [p.id, p]))
    for (const p of plan) assert.ok(byId.get(p.id).score != null || !byId.get(p.id).quiet, "an unrated chain never lands")
  }
})

test("the reach stays between a neighbourhood and a city", () => {
  assert.equal(introReach([]), 2200)
  assert.equal(introReach([20, 30]), 1200)
  assert.equal(introReach(Array(20).fill(90_000)), 8000)
})

test("ranking: rated first, one lucky 10 doesn't beat twenty 9s, unrated chains last", () => {
  const p = (name, avg_score, review_count, distance_m) => ({ name, avg_score, review_count, distance_m })
  const list = [p("Starbucks", null, 0, 10), p("Near", null, 0, 50), p("Lucky", 10, 1, 900), p("Loved", 9, 20, 2000), p("Rated Tims", 6, 1, 30)]
  const ranked = rankPlaces(list, x => /starbucks|tims/i.test(x.name)).map(x => x.name)
  assert.deepEqual(ranked, ["Loved", "Lucky", "Rated Tims", "Near", "Starbucks"])
})

test("scores on the map never cover each other, and the one you picked always shows", () => {
  for (let seed = 1; seed <= 100; seed++) {
    const r = rand(seed)
    const pins = Array.from({ length: 40 }, (_, i) => ({ id: `s${i}`, x: r() * 390, y: r() * 700, score: r() * 10 }))
    const crowded = crowdedScores(pins, "s7")
    const open = pins.filter(p => !crowded.has(p.id))
    assert.ok(!crowded.has("s7"))
    for (const a of open) for (const b of open) if (a !== b) assert.ok(Math.abs(a.x - b.x) >= 56 || Math.abs(a.y - b.y) >= 34)
  }
})
