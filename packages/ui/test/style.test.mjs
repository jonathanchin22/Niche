import assert from "node:assert/strict"
import { test } from "node:test"
import { importTs } from "../../../scripts/lib/import-ts.mjs"

const { TAKEN, buildMapStyle } = await importTs(new URL("../src/map/style.ts", import.meta.url).pathname)

const theme = {
  background: "#f7f3ee", water: "#dfe4df", park: "#ebe8d8", landuse: "#f2ede4", building: "#ece5d8",
  roadMajor: "#ffffff", roadMinor: "#fbf8f3", roadCasing: "#e4dccd", rail: "#ddd4c2",
  label: "#6b5c4a", halo: "#f7f3ee", pin: "#1c1410", pinText: "#faf8f4", dot: "#7d6858",
}
const style = buildMapStyle(theme)
const OPENMAPTILES_LAYERS = new Set(["water", "waterway", "landcover", "landuse", "park", "building", "transportation", "transportation_name", "place", "water_name", "boundary"])

test("every layer reads a real OpenMapTiles source layer", () => {
  for (const layer of style.layers) {
    if (layer.type === "background" || layer.source === TAKEN) continue
    assert.equal(layer.source, "openmaptiles", layer.id)
    assert.ok(OPENMAPTILES_LAYERS.has(layer["source-layer"]), `${layer.id}: ${layer["source-layer"]}`)
  }
})

test("layer ids are unique", () => {
  const ids = style.layers.map(l => l.id)
  assert.equal(new Set(ids).size, ids.length)
})

test("every colour comes from the theme", () => {
  const colours = new Set(Object.values(theme))
  const walk = (v, where) => {
    if (typeof v === "string" && v.startsWith("#")) assert.ok(colours.has(v), `${where}: ${v}`)
    else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${where}[${i}]`))
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, `${where}.${k}`)
  }
  for (const layer of style.layers) walk(layer.paint ?? {}, layer.id)
})

test("labels use fonts OpenFreeMap serves, and the glyphs URL is set", () => {
  assert.match(style.glyphs, /\{fontstack\}.*\{range\}/)
  for (const layer of style.layers.filter(l => l.layout?.["text-field"])) {
    for (const font of layer.layout["text-font"]) assert.match(font, /^Noto Sans (Regular|Bold|Italic)$/, layer.id)
  }
})

test("credits OpenFreeMap, OpenMapTiles and OpenStreetMap", () => {
  const attribution = style.sources.openmaptiles.attribution
  for (const name of ["OpenFreeMap", "OpenMapTiles", "OpenStreetMap"]) assert.ok(attribution.includes(name))
})

test("the space pins take is claimed before any name on the map is placed", () => {
  const last = style.layers.at(-1) // MapLibre places the top layer's symbols first
  assert.equal(last.source, TAKEN)
  assert.equal(last.layout["icon-allow-overlap"], true)
  assert.equal(last.layout["icon-ignore-placement"] ?? false, false)
})
