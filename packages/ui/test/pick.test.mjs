import { test } from "node:test"
import assert from "node:assert/strict"
import { importTs } from "../../../scripts/lib/import-ts.mjs"
import { edgePoint } from "../src/map/edge.ts"

const { NO_TASTE, PICK_RANGE_M, pickForYou, pickWords } = await importTs(new URL("../src/home/pick.ts", import.meta.url).pathname)
const { nestleScores, scoreRadius } = await importTs(new URL("../src/map/cluster.ts", import.meta.url).pathname)
const rand = seed => () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
const place = (id, avg_score, distance_m = 5000, review_count = avg_score == null ? 0 : 5) => ({ id, avg_score, review_count, distance_m })
const ask = (places, over = {}) => pickForYou(places, { taste: NO_TASTE, friends: new Set(), isQuiet: () => false, day: "2027-1-2", ...over })

test("your kind of drink beats a friend's visit, which beats a good score, which beats somewhere new", () => {
  const places = [place("new", null), place("rated", 9.8), place("friend", 7.2), place("taste", 7.1)]
  const taste = { beenPlaceIds: [], favouriteKinds: ["oolong"], kindScores: { taste: { oolong: 8.4 }, rated: { oolong: 7.9 } } }
  const friends = new Set(["friend"])
  const order = []
  for (let left = places; left.length; left = left.filter(p => p.id !== order.at(-1))) order.push(ask(left, { taste, friends }).place.id)
  assert.deepEqual(order, ["taste", "friend", "rated", "new"])
  assert.equal(pickWords(ask(places, { taste, friends }).reason).line, "you love oolong, and someone here gave theirs 8.4")
})

test("for any town: in range, never somewhere you've been, a quiet chain or somewhere disliked, and every reason is true", () => {
  for (let seed = 1; seed <= 400; seed++) {
    const r = rand(seed)
    const places = Array.from({ length: seed % 40 }, (_, i) => place(`p${i}`, r() < 0.4 ? r() * 10 : null, r() * 20000, 1 + Math.floor(r() * 9)))
      .map(p => (p.avg_score == null ? { ...p, review_count: 0 } : p))
    const some = odds => places.filter(() => r() < odds).map(p => p.id)
    const taste = { beenPlaceIds: some(0.2), favouriteKinds: ["matcha", "taro"], kindScores: Object.fromEntries(some(0.3).map(id => [id, { taro: 5 + r() * 5 }])) }
    const friends = new Set(some(0.2))
    const chains = new Set(some(0.3))
    const opts = { taste, friends, isQuiet: p => chains.has(p.id) }
    const got = ask(places, opts)
    assert.deepEqual(ask([...places].reverse(), opts), got, "the order places load in doesn't matter")
    if (!got) continue
    const { place: p, reason } = got
    assert.ok(p.distance_m >= PICK_RANGE_M.from && p.distance_m <= PICK_RANGE_M.to)
    assert.ok(!taste.beenPlaceIds.includes(p.id))
    if (p.avg_score == null) assert.ok(reason.why === "fresh" && !chains.has(p.id))
    else assert.ok(p.avg_score >= 7 && reason.why !== "fresh")
    if (reason.why === "friend") assert.ok(friends.has(p.id))
    if (reason.why === "taste") assert.ok(reason.score >= 8 && reason.score === taste.kindScores[p.id][reason.kind])
  }
})

test("today's pick stays put, and other days bring other places", () => {
  const places = Array.from({ length: 30 }, (_, i) => place(`p${i}`, null))
  const days = Array.from({ length: 30 }, (_, i) => ask(places, { day: `2027-1-${i + 1}` }).place.id)
  assert.ok(new Set(days).size > 12, `only ${new Set(days).size} different places in 30 days`)
  assert.equal(ask([...places, place("better", 9.9)], { keep: "p7" }).place.id, "p7")
  assert.notEqual(ask(places.filter(p => p.id !== "p7"), { keep: "p7" }).place.id, "p7")
})

test("the pointer is always on the clear part of the map, aimed at the pick, and gone once it's in view", () => {
  const clear = { left: 0, right: 390, top: 110, bottom: 750 }
  const r = rand(7)
  for (let i = 0; i < 2000; i++) {
    const t = { x: (r() - 0.5) * 4000, y: (r() - 0.5) * 4000 }
    const at = edgePoint(t, clear)
    const inside = t.x >= 0 && t.x <= 390 && t.y >= 110 && t.y <= 750
    assert.equal(at === null, inside)
    if (!at) continue
    assert.ok(at.x >= 31.9 && at.x <= 358.1 && at.y >= 141.9 && at.y <= 656.1, JSON.stringify(at))
    const gap = Math.hypot(t.x - at.x, t.y - at.y)
    const a = (at.angle * Math.PI) / 180
    assert.ok(Math.hypot(at.x + gap * Math.cos(a) - t.x, at.y + gap * Math.sin(a) - t.y) < 1e-6)
  }
  assert.equal(edgePoint({ x: 900, y: 300 }, { left: 0, right: 50, top: 0, bottom: 60 }), null) // no room
})

test("in any crowd, both the place you tapped and the one that's calling stay on the map", () => {
  for (let seed = 1; seed <= 300; seed++) {
    const r = rand(seed)
    const pins = Array.from({ length: 25 }, (_, i) => { const score = 5 + r() * 5; return { id: `s${i}`, x: r() * 220, y: r() * 220, score, r: scoreRadius(score) } })
    const [tapped, calling] = [pins[0], pins[1]]
    const { at, folded } = nestleScores(pins, [tapped.id, calling.id])
    assert.ok(at.has(tapped.id))
    if (Math.hypot(tapped.x - calling.x, tapped.y - calling.y) > tapped.r + calling.r) assert.ok(at.has(calling.id), `seed ${seed}`)
    assert.equal(at.size + [...folded.values()].flat().length, pins.length)
  }
})
