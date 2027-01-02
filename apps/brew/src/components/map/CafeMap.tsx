"use client"

import { useRouter } from "next/navigation"
import { PlacesMap, type PlacesMapProps } from "@niche/ui/map"
import { useMapTheme } from "./theme"

export type { MapCamera, MapPin } from "@niche/ui/map"

const NOUN: PlacesMapProps["noun"] = ["café", "cafés"]

/**
 * Cafés on a map (see @niche/ui/map). MapLibre is loaded only when this
 * mounts, so it never weighs down the list view. With `onSelect`, tapping a
 * pin selects it (the page shows a preview); without it, the place opens.
 */
export default function CafeMap(props: Omit<PlacesMapProps, "theme" | "label" | "noun" | "onOpen">) {
  const router = useRouter()
  const theme = useMapTheme()
  return <PlacesMap {...props} key={theme.background} theme={theme} label="Map of cafés near you" noun={NOUN} borderRadius={2} onOpen={href => router.push(href)} />
}
