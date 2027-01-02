import type { MapTheme } from "@niche/ui/map"

/** The map in one quiet colour family, so the app's own pins are what you see. */
export const MAP_THEME: MapTheme = {
  background: "#eee3d6",
  water: "#dccbb6",
  park: "#e5d6c4",
  landuse: "#eee3d6",
  building: "#e8dbcb",
  roadMajor: "#fdf9f3",
  roadMinor: "#f8f1e8",
  roadCasing: "#e3d5c3",
  rail: "#dccdb9",
  label: "#6b5c4a",
  halo: "#f7f3ee",
  pin: "#1c1410",
  pinText: "#faf8f4",
  dot: "#6b5c4a",
  mark: "bean",
  scoreFont: "var(--font-display)",
  quoteFont: "var(--font-hand)",
}
