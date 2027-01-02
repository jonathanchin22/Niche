"use client"

import { useEffect, useState } from "react"
import type { CatalogPlace, LatLng } from "@niche/database"
import type { MapCamera } from "./CafeMap"

const MIN_ZOOM = 8

export interface ViewPlaces {
  places: CatalogPlace[]
  /** How many places are in view in all; more than `places` when zoomed out. */
  total: number
  loading: boolean
}

/**
 * The places on the map's screen, loaded as it settles after each pan or
 * zoom (from /api/places/bbox), nearest to `from` (you) first.
 */
export function useViewPlaces(camera: MapCamera | null, from: LatLng | null, enabled = true): ViewPlaces {
  const [state, setState] = useState<ViewPlaces>({ places: [], total: 0, loading: false })
  // Further out than a metro area, places are too dense to be worth pinning.
  const b = camera && camera.zoom >= MIN_ZOOM ? camera.bounds : undefined
  const key = b ? [b.west, b.south, b.east, b.north].map(n => n.toFixed(5)).join(",") : null
  const fromKey = from ? `${from.lat.toFixed(5)},${from.lng.toFixed(5)}` : null

  useEffect(() => {
    if (!enabled || !key) return
    const ctrl = new AbortController()
    const t = setTimeout(async () => {
      setState(s => ({ ...s, loading: true }))
      const params = new URLSearchParams({ bounds: key })
      if (fromKey) params.set("from", fromKey)
      try {
        const res = await fetch(`/api/places/bbox?${params}`, { signal: ctrl.signal })
        if (!res.ok) throw new Error(String(res.status))
        const body: { places: CatalogPlace[]; total: number } = await res.json()
        // Nearest first, as the map expects when it frames you and the closest places.
        const places = [...body.places].sort((a, b) => a.distance_m - b.distance_m)
        setState({ places, total: body.total, loading: false })
      } catch {
        // Moved again (aborted) or offline: keep what's on the map.
        if (!ctrl.signal.aborted) setState(s => ({ ...s, loading: false }))
      }
    }, 250)
    return () => { clearTimeout(t); ctrl.abort() }
  }, [key, fromKey, enabled])

  return state
}
