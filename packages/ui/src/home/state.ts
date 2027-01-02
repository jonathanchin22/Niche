import type { MapCamera } from "../map/PlacesMap"

/** How home looked, kept for the tab session so coming back from a shop lands on the same map. */
export interface HomeState<P> {
  savedAt: number
  here: { lat: number; lng: number }
  located: boolean
  places: P[]
  camera: MapCamera | null
  selectedId: string | null
  view: "map" | "list"
}

const FRESH_MS = 20 * 60 * 1000

export function readHome<P>(key: string): HomeState<P> | null {
  try {
    const raw = sessionStorage.getItem(key)
    if (!raw) return null
    const state = JSON.parse(raw) as HomeState<P>
    return Date.now() - state.savedAt < FRESH_MS ? state : null
  } catch {
    return null
  }
}

export function writeHome<P>(key: string, state: Omit<HomeState<P>, "savedAt">) {
  try {
    sessionStorage.setItem(key, JSON.stringify({ ...state, savedAt: Date.now() }))
  } catch {
    // Private mode or storage full: coming back starts afresh.
  }
}

/** Takes a place that has closed off the kept map, for when it was reported on its own page. */
export function dropFromHome(key: string, placeId: string) {
  const was = readHome<{ id: string }>(key)
  if (was) writeHome(key, { ...was, places: was.places.filter(p => p.id !== placeId), selectedId: was.selectedId === placeId ? null : was.selectedId })
}

/** True the first time it's asked on this device. */
export function firstOpen(key: string): boolean {
  try {
    if (localStorage.getItem(key)) return false
    localStorage.setItem(key, "1")
    return true
  } catch {
    return true
  }
}

/** Today where they are, for the things that change once a day. */
export const today = (now = new Date()) => [now.getFullYear(), now.getMonth() + 1, now.getDate()].join("-")

/** The place picked for them today, and whether they've opened it. */
export interface TodaysPick { day: string; id: string; seen: boolean }

export function readPick(key: string, day: string): TodaysPick | null {
  try {
    const pick = JSON.parse(localStorage.getItem(key) ?? "null") as TodaysPick | null
    return pick?.day === day ? pick : null
  } catch {
    return null
  }
}

export function writePick(key: string, pick: TodaysPick) {
  try {
    localStorage.setItem(key, JSON.stringify(pick))
  } catch {
    // Private mode or storage full: it may call again after they've seen it.
  }
}
