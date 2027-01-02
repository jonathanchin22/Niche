import assert from "node:assert/strict"
import { test } from "node:test"
import { SHADES, mapShades } from "../src/map/shades.ts"

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
function hue([r, g, b]) {
  const max = Math.max(r, g, b), c = max - Math.min(r, g, b)
  return c === 0 ? null : 60 * ((max === r ? (g - b) / c + 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4) % 6)
}
const grey = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b

for (const [app, h, s] of [["boba", 158, 43], ["brew", 32, 38]]) {
  const map = mapShades(h, s)
  test(`${app}: one hue throughout`, () => {
    for (const [part, colour] of Object.entries(map)) {
      assert.match(colour, /^#[0-9a-f]{6}$/, part)
      const c = rgb(colour)
      // Near white, rounding to whole RGB values swamps the hue.
      if (Math.max(...c) - Math.min(...c) >= 10) assert.ok(Math.abs(hue(c) - h) < 6, `${part}: ${hue(c)}`)
    }
  })
  test(`${app}: areas that meet are told apart by shade alone`, () => {
    const areas = ["landuse", "background", "town", "campus", "park", "water"].map(p => grey(rgb(map[p])))
    for (let i = 1; i < areas.length; i++) assert.ok(areas[i - 1] - areas[i] >= 5, `step ${i}`)
    assert.ok(grey(rgb(map.water)) - grey(rgb(map.highway)) >= 20)
    assert.ok(grey(rgb(map.roadMajor)) - grey(rgb(map.roadCasing)) >= 30)
  })
}

test("every part has a shade", () => assert.equal(Object.keys(mapShades(0, 0)).length, Object.keys(SHADES).length))
