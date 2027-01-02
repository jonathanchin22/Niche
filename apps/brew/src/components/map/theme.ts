import { mapShades, type MapTheme } from "@niche/ui/map"

/** One coffee tone throughout: areas differ by shade, never by colour, so the dark pins stand out. */
export const MAP_THEME: MapTheme = {
  ...mapShades(32, 38),
  name: "#1c1410",
  pin: "#1c1410",
  pinText: "#faf8f4",
  dot: "#6b5c4a",
  mark: "bean",
  scoreFont: "var(--font-display)",
  quoteFont: "var(--font-hand)",
}
