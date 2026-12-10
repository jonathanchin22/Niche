"use client"

import { useRouter } from "next/navigation"
import { PlacesMap, type MapTheme, type PlacesMapProps } from "@niche/ui/map"

export type { MapCamera, MapPin } from "@niche/ui/map"

// The base map in the app's colours: cream paper, ink labels, soft greens.
const THEME: MapTheme = {
  background: "#f7f3ee",
  water: "#dfe4df",
  park: "#ebe8d8",
  landuse: "#f2ede4",
  building: "#ece5d8",
  roadMajor: "#ffffff",
  roadMinor: "#fbf8f3",
  roadCasing: "#e4dccd",
  rail: "#ddd4c2",
  label: "#6b5c4a",
  halo: "#f7f3ee",
  pin: "#1c1410",
  pinText: "#faf8f4",
  dot: "#7d6858",
}

const NOUN: PlacesMapProps["noun"] = ["café", "cafés"]

/**
 * Cafés on a map (see @niche/ui/map). MapLibre is loaded only when this
 * mounts, so it never weighs down the list view. With `onSelect`, tapping a
 * pin selects it (the page shows a preview); without it, the place opens.
 */
export default function CafeMap(props: Omit<PlacesMapProps, "theme" | "label" | "noun" | "onOpen">) {
  const router = useRouter()
  return <PlacesMap {...props} theme={THEME} label="Map of cafés near you" noun={NOUN} borderRadius={2} onOpen={href => router.push(href)} />
}
