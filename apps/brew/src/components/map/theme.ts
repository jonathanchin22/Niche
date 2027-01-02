"use client"

import { useMemo } from "react"
import { BREW_PALETTES, paletteShades, useMapPalette, type MapTheme } from "@niche/ui/map"

/** Everything on the map that doesn't change with its colour: the app's own pins and type. */
const PINS = {
  name: "#1c1410",
  pin: "#1c1410",
  pinText: "#faf8f4",
  dot: "#6b5c4a",
  mark: "bean",
  scoreFont: "var(--font-display)",
  quoteFont: "var(--font-hand)",
} as const

export const PIN_COLOUR = PINS.pin

/** The map colour picked in settings, on this device. */
export const useMapColour = () => useMapPalette("brew:map-colour", BREW_PALETTES)

/** The map's look: one colour throughout (yours, or brew's own), areas differing only by shade, with brew's pins. */
export function useMapTheme(): MapTheme {
  const [palette] = useMapColour()
  return useMemo(() => ({ ...paletteShades(palette), ...PINS }), [palette])
}
