import { test } from "node:test"
import assert from "node:assert/strict"
import { INTRO_MS, areaZoom, introEase, introReach, metresPerPixel, planIntro, zoomToFit } from "../src/map/intro.ts"
import { importTs } from "../../../scripts/lib/import-ts.mjs"
import { nameBox, placeNames } from "../src/map/names.ts"
import { rankPlaces } from "../src/home/rank.ts"

const { MAX_ROLL_PX, clearEdge, nestleScores, scoreRadius } = await importTs(new URL("../src/map/cluster.ts", import.meta.url).pathname)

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

const scored = (id, x, y, score) => ({ id, x, y, score, r: scoreRadius(score) })

test("scores never cover each other, none goes missing, and none strays far", () => {
  for (let seed = 1; seed <= 200; seed++) {
    const r = rand(seed)
    // From spread out to all in one spot.
    const room = (seed % 20) / 19
    const pins = Array.from({ length: 40 }, (_, i) => scored(`s${i}`, r() * 390 * room, r() * 700 * room, r() * 10))
    const { at, folded } = nestleScores(pins, "s7")
    assert.ok(at.has("s7"))
    const open = pins.filter(p => at.has(p.id)).map(p => ({ ...p, ...at.get(p.id) }))
    for (const a of open) for (const b of open) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r - 1e-6)
    for (const p of pins) if (at.has(p.id)) assert.ok(Math.hypot(at.get(p.id).x - p.x, at.get(p.id).y - p.y) <= MAX_ROLL_PX)
    for (const host of folded.keys()) assert.ok(at.has(host))
    assert.deepEqual([...at.keys(), ...[...folded.values()].flat()].sort(), pins.map(p => p.id).sort())
  }
})

test("two rated neighbours both keep their score at any zoom, and the better one stays put", () => {
  for (let apart = 0; apart <= 80; apart++) for (let turn = 0; turn < 12; turn++) {
    const a = (turn * Math.PI) / 6
    const { at, folded } = nestleScores([scored("seven", 200 + Math.cos(a) * apart, 300 + Math.sin(a) * apart, 7), scored("sevenfive", 200, 300, 7.5)], null)
    assert.equal(folded.size, 0)
    assert.deepEqual(at.get("sevenfive"), { x: 200, y: 300 })
    assert.ok(at.has("seven"))
  }
})

test("however many share its spot, the best place keeps its name", () => {
  const screen = { width: 390, height: 700 }
  for (let seed = 1; seed <= 400; seed++) {
    const r = rand(seed)
    const near = Array.from({ length: 1 + (seed % 9) }, (_, i) => ({ ...scored(`n${Math.floor(r() * 1e6)}-${i}`, 195 + (r() - 0.5) * 90 * (seed % 3), 350 + (r() - 0.5) * 90 * (seed % 3), 6.5), name: { w: 120, h: 17 } }))
    const pins = [{ ...scored("best", 195, 350, 8.9), name: { w: 80, h: 17 } }, ...near]
    const { at } = nestleScores(pins, null, { screen })
    assert.deepEqual(at.get("best"), { x: 195, y: 350 })
    const shown = pins.filter(p => at.has(p.id)).map(p => ({ id: p.id, r: p.r, ...p.name, ...at.get(p.id), rank: 11 - p.score, overMinor: true }))
    // Only a neighbour standing on its own spot may take the room.
    const fixed = near.filter(p => at.get(p.id)?.x === p.x && at.get(p.id)?.y === p.y).length
    if (fixed === 0) assert.ok(placeNames(shown, shown, screen).has("best"), `seed ${seed}`)
  }
})

test("any two scores at one address both show, and zoomed all the way in so does everyone", () => {
  for (let a = 1; a <= 10; a += 0.5) for (let b = 1; b <= a; b += 0.5) assert.equal(nestleScores([scored("a", 195, 350, a), scored("b", 195, 350, b)], null).folded.size, 0, `${a} and ${b}`)
  const plaza = Array.from({ length: 25 }, (_, i) => ({ ...scored(`p${i}`, 195, 350, 5 + (i % 10) / 2), name: { w: 110, h: 17 } }))
  assert.equal(nestleScores(plaza, null, { maxRoll: Infinity }).folded.size, 0)
})

test("the +2 sits on the side away from the neighbours", () => {
  const c = { x: 0, y: 0, r: 20 }
  assert.ok(clearEdge(c, [{ x: 30, y: -30, r: 20 }]).x < 0)
  assert.ok(clearEdge(c, [{ x: -41, y: 0, r: 20 }]).x > 0)
  const alone = clearEdge(c, [])
  assert.ok(alone.x > 0 && alone.y < 0)
})

test("picking a place that already shows doesn't shuffle the map", () => {
  const pins = [scored("a", 100, 100, 9), scored("b", 110, 100, 8), scored("c", 95, 110, 7)]
  assert.deepEqual(nestleScores(pins, "b"), nestleScores(pins, null))
})

test("a better score is never drawn smaller", () => {
  for (let s = 0; s < 10; s += 0.1) assert.ok(scoreRadius(s + 0.1) >= scoreRadius(s))
  assert.ok(scoreRadius(9.5) > scoreRadius(7.5) * 1.2)
})

test("names never run into each other or cover a pin, and the selected one always shows", () => {
  const screen = { width: 390, height: 760 }
  for (let seed = 1; seed <= 200; seed++) {
    const r = rand(seed)
    const pins = Array.from({ length: 60 }, (_, i) => ({ id: `n${i}`, x: r() * 390, y: r() * 760, r: 5 + r() * 24, w: 40 + r() * 110, h: 15, rank: i === 3 ? 0 : 1 + r() * 30 }))
    const sides = placeNames(pins, pins, screen)
    assert.ok(sides.has("n3"))
    const boxes = pins.filter(p => sides.has(p.id) && p.id !== "n3").map(p => nameBox(p, sides.get(p.id)))
    for (const a of boxes) {
      assert.ok(a.left >= 0 && a.right <= 390 && a.top >= 0 && a.bottom <= 760)
      for (const b of boxes) if (a !== b) assert.ok(a.left >= b.right || a.right <= b.left || a.top >= b.bottom || a.bottom <= b.top)
      for (const p of pins) assert.ok(a.left >= p.x + p.r || a.right <= p.x - p.r || a.top >= p.y + p.r || a.bottom <= p.y - p.r)
    }
  }
})

test("with room to spare, every name shows, under its pin", () => {
  const pins = [1, 2, 3].map(i => ({ id: `p${i}`, x: 195, y: i * 150, r: 11, w: 90, h: 15, rank: 20 }))
  assert.deepEqual([...placeNames(pins, pins, { width: 390, height: 760 }).values()], ["below", "below", "below"])
})

test("searching a city lands close enough to fill in its shops, on any phone; a country shows whole", () => {
  for (const lat of [0, 25, 43.5, 60]) for (const screen of [{ width: 360, height: 640 }, { width: 430, height: 932 }]) {
    const box = d => ({ west: -80 - d, east: -80 + d, south: lat - d, north: lat + d })
    for (const d of [0, 0.005, 0.05, 0.3]) {
      const z = areaZoom(box(d), screen)
      const m = metresPerPixel(lat, z)
      assert.ok((screen.height * m) / 111_320 <= 0.06, `${lat} ${d} tall`)
      assert.ok((screen.width * m) / (111_320 * Math.cos((lat * Math.PI) / 180)) <= 0.06, `${lat} ${d} wide`)
      assert.ok(z <= 15.5)
    }
    assert.ok(areaZoom(box(15), screen) < 7)
  }
})
