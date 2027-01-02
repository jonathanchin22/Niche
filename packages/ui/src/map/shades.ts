import type { MapTheme } from "./theme"

type BaseColours = Required<Pick<MapTheme,
  "background" | "water" | "park" | "landuse" | "town" | "campus" | "building" |
  "roadMajor" | "roadMinor" | "highway" | "border" | "roadCasing" | "rail" | "label" | "placeName" | "areaName" | "halo">>

/** How light each part of the map is, 0–100. Areas step down from homes to water; lines are lightest or darkest. */
export const SHADES: Record<keyof BaseColours, number> = {
  roadMajor: 99, roadMinor: 98, halo: 98,
  landuse: 94, background: 90.5, building: 89, town: 87, roadCasing: 82, campus: 84, park: 80, rail: 76, water: 69,
  highway: 58, border: 42, areaName: 44, label: 32, placeName: 27,
}

/** A base map in one colour: every part shares its hue and saturation and differs only in shade. */
export function mapShades(hue: number, saturation: number): BaseColours {
  const at = (lightness: number) => hex(hue, saturation / 100, lightness / 100)
  return Object.fromEntries(Object.entries(SHADES).map(([part, l]) => [part, at(l)])) as unknown as BaseColours
}

function hex(h: number, s: number, l: number) {
  const channel = (n: number) => {
    const k = (n + h / 30) % 12
    return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
  }
  return `#${[0, 8, 4].map(n => channel(n).toString(16).padStart(2, "0")).join("")}`
}
