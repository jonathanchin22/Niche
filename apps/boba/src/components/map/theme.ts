"use client"

import { useMemo } from "react"
import { BOBA_PALETTES, paletteShades, useMapPalette, type MapTheme } from "@niche/ui/map"

/** Everything on the map that doesn't change with its colour: the app's own pins and type. */
const PINS = {
  name: "#17241d",
  pin: "#17241d",
  pinText: "#fcfbf7",
  pinActive: "#2d6a4f",
  dot: "#56615a",
  mark: "pearl",
  scoreFont: "var(--font-display)",
  quoteFont: "var(--font-hand)",
} as const

export const PIN_COLOUR = PINS.pin

/** The map colour picked in settings, on this device. */
export const useMapColour = () => useMapPalette("boba:map-colour", BOBA_PALETTES)

/** The map's look: one colour throughout (yours, or boba's own), areas differing only by shade, with boba's pins. */
export function useMapTheme(): MapTheme {
  const [palette] = useMapColour()
  return useMemo(() => ({ ...paletteShades(palette), ...PINS }), [palette])
}
