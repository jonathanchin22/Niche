import { mapShades, type MapTheme } from "@niche/ui/map"

/** One fresh mint throughout: areas differ by shade, never by colour, so the dark pins stand out. */
export const MAP_THEME: MapTheme = {
  ...mapShades(158, 43),
  name: "#17241d",
  pin: "#17241d",
  pinText: "#fcfbf7",
  pinActive: "#2d6a4f",
  dot: "#56615a",
  mark: "pearl",
  scoreFont: "var(--font-display)",
  quoteFont: "var(--font-hand)",
}
