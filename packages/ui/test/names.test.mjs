import assert from "node:assert/strict"
import { test } from "node:test"
import { placeNames, shortName, tilesOver } from "../src/map/names.ts"

test("a name drops the city it's in, and nothing else", () => {
  assert.equal(shortName("It's Boba Time -Irvine", "Irvine"), "It's Boba Time")
  assert.equal(shortName("Tp Tea – Irvine", "Irvine"), "Tp Tea")
  assert.equal(shortName("T To Tea Irvine", "irvine"), "T To Tea")
  assert.equal(shortName("Gong Cha Santa Ana", "Santa Ana"), "Gong Cha")
  assert.equal(shortName("Irvine", "Irvine"), "Irvine")
  assert.equal(shortName("Newtustin", "Tustin"), "Newtustin")
  assert.equal(shortName("Ding Tea - Tustin", "Irvine"), "Ding Tea - Tustin")
  assert.equal(shortName("Irvine Tea House", "Irvine"), "Irvine Tea House")
  assert.equal(shortName("Tastea", ""), "Tastea")
})

const pin = (id, x, y) => ({ id, x, y, r: 11, w: 80, h: 14, rank: 20 })

test("names stay out from under the search bar and the menu", () => {
  const screen = { width: 390, height: 700, coveredAbove: 110, coveredBelow: 96 }
  const sides = placeNames([pin("top", 200, 90), pin("mid", 200, 300), pin("end", 200, 690)], [], screen)
  assert.deepEqual([...sides.keys()], ["mid"])
  const edge = placeNames([pin("a", 200, 595)], [], screen) // no room below it, so it goes beside or above
  assert.notEqual(edge.get("a"), "below")
})

test("names keep air between them", () => {
  const sides = placeNames([pin("a", 100, 300), pin("b", 186, 300)], [], { width: 390, height: 700 })
  assert.equal(sides.get("a"), "below")
  assert.notEqual(sides.get("b"), "below") // 6px apart side by side is too close
})

test("tiles cover the whole of every box", () => {
  const box = { left: 10, right: 95, top: 5, bottom: 24 }
  const tiles = tilesOver([box], 16)
  for (let x = box.left; x <= box.right; x += 1) for (let y = box.top; y <= box.bottom; y += 1) {
    assert.ok(tiles.some(t => Math.abs(t.x - x) <= 8 && Math.abs(t.y - y) <= 8), `${x},${y}`)
  }
})

test("a rated place's name goes over an unrated dot rather than missing, but never over a score", () => {
  const screen = { width: 390, height: 700 }
  const pin = { id: "best", x: 200, y: 300, r: 24, w: 80, h: 15, rank: 2, overMinor: true }
  const around = minor => [[0, 40], [60, 0], [-60, 0], [0, -40]].map(([x, y]) => ({ x: 200 + x, y: 300 + y, r: 11, minor }))
  assert.equal(placeNames([pin], around(true), screen).get("best"), "below")
  assert.equal(placeNames([pin], around(false), screen).has("best"), false)
  assert.equal(placeNames([{ ...pin, overMinor: false }], around(true), screen).has("best"), false)
})
