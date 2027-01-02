import assert from "node:assert/strict"
import { test } from "node:test"
import { importTs } from "../../../scripts/lib/import-ts.mjs"
import { SHADES, mapShades } from "../src/map/shades.ts"

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
function hue([r, g, b]) {
  const max = Math.max(r, g, b), c = max - Math.min(r, g, b)
  return c === 0 ? null : 60 * ((max === r ? (g - b) / c + 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4) % 6)
}
const grey = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b

const { BOBA_PALETTES, BREW_PALETTES, findPalette } = await importTs(new URL("../src/map/palettes.ts", import.meta.url).pathname)
const PINS = { boba: "#17241d", brew: "#1c1410" }
/** WCAG contrast. */
const light = hex => rgb(hex).map(v => v / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0)
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }

for (const [app, palettes] of [["boba", BOBA_PALETTES], ["brew", BREW_PALETTES]]) {
  for (const { name, hue: h, saturation } of palettes) {
    const map = mapShades(h, saturation)
    test(`${app} ${name}: one hue, areas told apart by shade, everything readable`, () => {
      for (const [part, colour] of Object.entries(map)) {
        assert.match(colour, /^#[0-9a-f]{6}$/, part)
        const c = rgb(colour)
        // Near white or grey, rounding to whole RGB values swamps the hue.
        const off = Math.max(...c) - Math.min(...c) >= 10 ? Math.abs(hue(c) - h) : 0
        assert.ok(Math.min(off, 360 - off) < 7, `${part}: ${hue(c)}`)
      }
      const areas = ["landuse", "background", "town", "campus", "park", "water"].map(p => grey(rgb(map[p])))
      for (let i = 1; i < areas.length; i++) assert.ok(areas[i - 1] - areas[i] >= 5, `step ${i}: ${areas[i - 1] - areas[i]}`)
      assert.ok(grey(rgb(map.water)) - grey(rgb(map.highway)) >= 15)
      for (const area of ["landuse", "background", "town", "campus", "park"]) {
        assert.ok(contrast(map.placeName, map[area]) >= 4.5, `place names on ${area}`)
        assert.ok(contrast(map.areaName, map[area]) >= 2, `neighbourhood names on ${area}`)
        assert.ok(contrast(PINS[app], map[area]) >= 7, `pins on ${area}`)
      }
    })
  }
  test(`${app}: palettes have their own ids and names, and an unknown saved one falls back`, () => {
    assert.equal(new Set(palettes.map(p => p.id)).size, palettes.length)
    assert.equal(new Set(palettes.map(p => p.name)).size, palettes.length)
    assert.equal(findPalette(palettes, "gone").id, palettes[0].id)
    assert.equal(findPalette(palettes, palettes[2].id).id, palettes[2].id)
  })
}

test("every part has a shade", () => assert.equal(Object.keys(mapShades(0, 0)).length, Object.keys(SHADES).length))
