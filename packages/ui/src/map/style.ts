import type { ExpressionSpecification, StyleSpecification } from "maplibre-gl"
import type { MapTheme } from "./theme"

/** OpenFreeMap's vector tiles (OpenMapTiles schema): free, no key. */
const TILES_URL = "https://tiles.openfreemap.org/planet"
const GLYPHS_URL = "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf"

export const OPENFREEMAP_ATTRIBUTION =
  '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> ' +
  '<a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> ' +
  'Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'

const REGULAR = ["Noto Sans Regular"]
const BOLD = ["Noto Sans Bold"]
const ITALIC = ["Noto Sans Italic"]

const HIGHWAY = ["motorway", "trunk"]
const MAJOR = ["primary", "secondary", "tertiary"]
const MINOR = ["minor", "service"]

/** The source, layer and image holding the space pins and their names take. */
export const TAKEN = "taken"
/** The see-through image's side, in pixels. */
export const TAKEN_PX = 16

/** Line width that doubles per zoom level, like the roads themselves. */
function width(base: number, stops: [number, number][]): ExpressionSpecification {
  return ["interpolate", ["exponential", base], ["zoom"], ...stops.flat()]
}

const notTunnel: ExpressionSpecification = ["!=", ["get", "brunnel"], "tunnel"]
function classIn(classes: string[]): ExpressionSpecification {
  return ["in", ["get", "class"], ["literal", classes]]
}

/**
 * A quiet base map for finding cafés and tea shops, in the app's own colours.
 * Homes, shopping streets, campuses, parks and water each have their own shade,
 * and highways, borders and bold place names tell one part of town from another. No shop icons or road
 * shields; the app's own pins are the points of interest.
 */
export function buildMapStyle(theme: MapTheme, { tilesUrl = TILES_URL, glyphsUrl = GLYPHS_URL } = {}): StyleSpecification {
  return {
    version: 8,
    glyphs: glyphsUrl,
    sources: {
      openmaptiles: { type: "vector", url: tilesUrl, attribution: OPENFREEMAP_ATTRIBUTION },
      [TAKEN]: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
    },
    layers: [
      { id: "background", type: "background", paint: { "background-color": theme.background } },
      {
        id: "landuse", type: "fill", source: "openmaptiles", "source-layer": "landuse",
        filter: classIn(["residential", "suburb", "neighbourhood", "industrial"]),
        paint: { "fill-color": theme.landuse },
      },
      {
        id: "town", type: "fill", source: "openmaptiles", "source-layer": "landuse",
        filter: classIn(["commercial", "retail"]),
        paint: { "fill-color": theme.town ?? theme.landuse },
      },
      {
        id: "campus", type: "fill", source: "openmaptiles", "source-layer": "landuse",
        filter: classIn(["university", "college", "school", "hospital"]),
        paint: { "fill-color": theme.campus ?? theme.landuse },
      },
      {
        id: "landcover", type: "fill", source: "openmaptiles", "source-layer": "landcover",
        filter: classIn(["grass", "wood", "farmland", "wetland"]),
        paint: { "fill-color": theme.park, "fill-opacity": 0.8 },
      },
      { id: "park", type: "fill", source: "openmaptiles", "source-layer": "park", paint: { "fill-color": theme.park } },
      { id: "water", type: "fill", source: "openmaptiles", "source-layer": "water", paint: { "fill-color": theme.water } },
      {
        id: "waterway", type: "line", source: "openmaptiles", "source-layer": "waterway", minzoom: 10,
        paint: { "line-color": theme.water, "line-width": width(1.4, [[10, 0.6], [18, 4]]) },
      },
      {
        id: "building", type: "fill", source: "openmaptiles", "source-layer": "building", minzoom: 14,
        paint: { "fill-color": theme.building, "fill-outline-color": theme.roadCasing },
      },
      {
        id: "path", type: "line", source: "openmaptiles", "source-layer": "transportation", minzoom: 15,
        filter: ["all", ["==", ["get", "class"], "path"], notTunnel],
        paint: { "line-color": theme.roadCasing, "line-width": 1, "line-dasharray": [2, 2] },
      },
      {
        id: "rail", type: "line", source: "openmaptiles", "source-layer": "transportation", minzoom: 12,
        filter: ["all", classIn(["rail", "transit"]), notTunnel],
        paint: { "line-color": theme.rail, "line-width": width(1.4, [[12, 0.8], [18, 2.5]]) },
      },
      {
        id: "road-minor-casing", type: "line", source: "openmaptiles", "source-layer": "transportation", minzoom: 14,
        filter: ["all", classIn(MINOR), notTunnel],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": theme.roadCasing, "line-width": width(1.6, [[14, 3], [18, 18]]) },
      },
      {
        id: "road-minor", type: "line", source: "openmaptiles", "source-layer": "transportation", minzoom: 12,
        filter: ["all", classIn(MINOR), notTunnel],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": theme.roadMinor, "line-width": width(1.6, [[12, 0.6], [14, 2], [18, 16]]) },
      },
      {
        id: "road-major-casing", type: "line", source: "openmaptiles", "source-layer": "transportation", minzoom: 8,
        filter: ["all", classIn(MAJOR), notTunnel],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": theme.roadCasing, "line-width": width(1.5, [[8, 1], [12, 3], [18, 24]]) },
      },
      {
        id: "road-major", type: "line", source: "openmaptiles", "source-layer": "transportation", minzoom: 8,
        filter: ["all", classIn(MAJOR), notTunnel],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": theme.roadMajor, "line-width": width(1.5, [[8, 0.5], [12, 1.8], [18, 20]]) },
      },
      {
        id: "highway-casing", type: "line", source: "openmaptiles", "source-layer": "transportation", minzoom: 7,
        filter: ["all", classIn(HIGHWAY), notTunnel],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": theme.roadCasing, "line-width": width(1.5, [[7, 1.5], [12, 5], [18, 28]]) },
      },
      {
        id: "highway", type: "line", source: "openmaptiles", "source-layer": "transportation", minzoom: 7,
        filter: ["all", classIn(HIGHWAY), notTunnel],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": theme.highway ?? theme.roadMajor, "line-width": width(1.5, [[7, 1], [12, 3.2], [18, 23]]) },
      },
      {
        id: "border", type: "line", source: "openmaptiles", "source-layer": "boundary", minzoom: 9,
        filter: ["all", ["<=", ["get", "admin_level"], 8], ["!=", ["get", "maritime"], 1]],
        paint: { "line-color": theme.border ?? theme.rail, "line-width": 1.4, "line-dasharray": [4, 3] },
      },
      {
        id: "water-name", type: "symbol", source: "openmaptiles", "source-layer": "water_name", minzoom: 11,
        layout: { "text-field": ["get", "name"], "text-font": ITALIC, "text-size": 12 },
        paint: { "text-color": theme.label, "text-halo-color": theme.halo, "text-halo-width": 1.5, "text-opacity": 0.8 },
      },
      {
        id: "road-name", type: "symbol", source: "openmaptiles", "source-layer": "transportation_name", minzoom: 14.5,
        filter: classIn([...HIGHWAY, ...MAJOR, ...MINOR]),
        layout: { "symbol-placement": "line", "text-field": ["get", "name"], "text-font": REGULAR, "text-size": 11 },
        paint: { "text-color": theme.label, "text-halo-color": theme.halo, "text-halo-width": 1.5, "text-opacity": 0.85 },
      },
      {
        id: "place-neighbourhood", type: "symbol", source: "openmaptiles", "source-layer": "place", minzoom: 11, maxzoom: 16,
        filter: classIn(["suburb", "neighbourhood", "quarter"]),
        layout: {
          "text-field": ["get", "name"],
          "text-font": REGULAR, "text-size": ["interpolate", ["linear"], ["zoom"], 11, 9.5, 15, 12], "text-transform": "uppercase", "text-letter-spacing": 0.1, "text-max-width": 8,
          // Steps aside for the app's pins and names, or goes without.
          "text-variable-anchor": ["center", "top", "bottom", "left", "right"], "text-radial-offset": 1.2, "text-padding": 12,
        },
        paint: { "text-color": theme.areaName ?? theme.placeName ?? theme.label, "text-halo-color": theme.halo, "text-halo-width": 1 },
      },
      {
        id: "place-town", type: "symbol", source: "openmaptiles", "source-layer": "place", minzoom: 8, maxzoom: 14,
        filter: classIn(["city", "town", "village"]),
        layout: {
          "text-field": ["get", "name"], "text-font": BOLD,
          "text-size": ["interpolate", ["linear"], ["zoom"], 8, 13, 13, 18],
        },
        paint: { "text-color": theme.placeName ?? theme.label, "text-halo-color": theme.halo, "text-halo-width": 2 },
      },
      // Nothing to see: it holds the space the app's own pins and names take, so map names keep clear. On top, so it's placed first.
      {
        id: TAKEN, type: "symbol", source: TAKEN,
        layout: { "icon-image": TAKEN, "icon-allow-overlap": true, "icon-padding": 1 },
      },
    ],
  }
}
