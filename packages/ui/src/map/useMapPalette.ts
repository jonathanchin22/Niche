"use client"

import { useCallback, useSyncExternalStore } from "react"
import { findPalette, type MapPalette, type MapPalettes } from "./palettes"

const CHANGED = "niche:map-palette"

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange)
  window.addEventListener("storage", onChange)
  return () => {
    window.removeEventListener(CHANGED, onChange)
    window.removeEventListener("storage", onChange)
  }
}

/** The map colour picked on this device, and how to change it. Returns false if the device won't store it. */
export function useMapPalette(key: string, palettes: MapPalettes): [MapPalette, (id: string) => boolean] {
  const id = useSyncExternalStore(subscribe, () => read(key), () => null)
  const choose = useCallback((next: string) => {
    try {
      localStorage.setItem(key, next)
    } catch {
      return false
    }
    window.dispatchEvent(new Event(CHANGED))
    return true
  }, [key])
  return [findPalette(palettes, id), choose]
}
