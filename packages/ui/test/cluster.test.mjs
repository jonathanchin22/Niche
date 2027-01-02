import assert from "node:assert/strict"
import { test } from "node:test"
import { importTs } from "../../../scripts/lib/import-ts.mjs"

const { clusterPoints, centroid } = await importTs(new URL("../src/map/cluster.ts", import.meta.url).pathname)

const pt = (id, x, y, pinned = false) => ({ id, x, y, pinned })

test("points far apart stay single", () => {
  const r = clusterPoints([pt("a", 0, 0), pt("b", 100, 0), pt("c", 0, 100)], 30)
  assert.deepEqual(r.singles.sort(), ["a", "b", "c"])
  assert.deepEqual(r.clusters, [])
})

test("overlapping points become one group with a stable key", () => {
  const r = clusterPoints([pt("b", 10, 0), pt("a", 0, 0), pt("c", 0, 20), pt("far", 300, 300)], 30)
  assert.deepEqual(r.singles, ["far"])
  assert.equal(r.clusters.length, 1)
  assert.deepEqual(r.clusters[0].ids.sort(), ["a", "b", "c"])
  assert.equal(r.clusters[0].key, "group:3:a")
})

test("a pinned point (reviewed or selected) is never grouped", () => {
  const r = clusterPoints([pt("a", 0, 0, true), pt("b", 5, 0), pt("c", 8, 0)], 30)
  assert.ok(r.singles.includes("a"))
  assert.deepEqual(r.clusters.map(c => c.ids.sort()), [["b", "c"]])
})

test("the result doesn't depend on the order places arrive in", () => {
  const pts = Array.from({ length: 200 }, (_, i) => pt(`p${i}`, (i * 37) % 400, (i * 91) % 300))
  const shuffled = [...pts].sort((a, b) => ((a.x * 7 + a.y) % 13) - ((b.x * 7 + b.y) % 13))
  const norm = r => JSON.stringify({ s: [...r.singles].sort(), c: r.clusters.map(c => c.key).sort() })
  assert.equal(norm(clusterPoints(pts, 30)), norm(clusterPoints(shuffled, 30)))
})

test("every point is accounted for exactly once", () => {
  const pts = Array.from({ length: 500 }, (_, i) => pt(`p${i}`, Math.sin(i) * 200 + 200, Math.cos(i * 1.7) * 150 + 150, i % 17 === 0))
  const r = clusterPoints(pts, 30)
  const seen = [...r.singles, ...r.clusters.flatMap(c => c.ids)]
  assert.equal(seen.length, pts.length)
  assert.equal(new Set(seen).size, pts.length)
  for (const c of r.clusters) assert.ok(c.ids.length >= 2)
})

test("a group's members are all within the radius of its first point", () => {
  const pts = Array.from({ length: 300 }, (_, i) => pt(`p${String(i).padStart(3, "0")}`, (i * 13) % 250, (i * 29) % 250))
  const byId = new Map(pts.map(p => [p.id, p]))
  for (const c of clusterPoints(pts, 30).clusters) {
    const first = byId.get(c.ids[0])
    for (const id of c.ids) {
      const p = byId.get(id)
      assert.ok(Math.hypot(p.x - first.x, p.y - first.y) <= 30)
    }
  }
})

test("centroid", () => {
  assert.deepEqual(centroid([{ lat: 1, lng: 2 }, { lat: 3, lng: 4 }]), { lat: 2, lng: 3 })
})
