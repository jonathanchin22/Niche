"use client"

import { useRouter } from "next/navigation"
import { PlacesMap, type MapTheme, type PlacesMapProps } from "@niche/ui/map"

export type { MapCamera, MapPin } from "@niche/ui/map"

// The base map in the app's colours: rice paper, leaf labels, jade pins.
const THEME: MapTheme = {
  background: "#f6f3ec",
  water: "#d6e6dc",
  park: "#e3eee7",
  landuse: "#f1ede3",
  building: "#ebe5d6",
  roadMajor: "#ffffff",
  roadMinor: "#fbf9f4",
  roadCasing: "#e2dccd",
  rail: "#dbd6c8",
  label: "#56615a",
  halo: "#f6f3ec",
  pin: "#2d6a4f",
  pinText: "#fcfbf7",
  dot: "#56615a",
}

const NOUN: PlacesMapProps["noun"] = ["shop", "shops"]

/**
 * Boba and tea shops on a map (see @niche/ui/map). MapLibre is loaded only when this
 * mounts, so it never weighs down the list view. With `onSelect`, tapping a
 * pin selects it (the page shows a preview); without it, the place opens.
 */
export default function CafeMap(props: Omit<PlacesMapProps, "theme" | "label" | "noun" | "onOpen">) {
  const router = useRouter()
  return <PlacesMap {...props} theme={THEME} label="Map of shops near you" noun={NOUN} borderRadius={18} onOpen={href => router.push(href)} />
}
