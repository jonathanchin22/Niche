"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import type { Map as MapLibreMap, Marker } from "maplibre-gl"
import "maplibre-gl/dist/maplibre-gl.css"
import { centroid, clusterPoints } from "./cluster"
import { buildMapStyle } from "./style"
import type { MapTheme } from "./theme"

/** A pin: reviewed places show their score; unreviewed ones a quiet dot. */
export interface MapPin { id: string; name: string; lat: number; lng: number; score: number | null; href: string }

/** A longitude/latitude box. */
export interface Bounds { west: number; south: number; east: number; north: number }

/** Where the map is looking: `radius` is metres from the centre to a corner, `bounds` what's on screen. */
export interface MapCamera { lat: number; lng: number; zoom: number; radius?: number; bounds?: Bounds }

export interface PlacesMapProps {
  center: { lat: number; lng: number }
  pins: MapPin[]
  theme: MapTheme
  /** The map's accessible name, e.g. "Map of cafés near you". */
  label: string
  /** What a place is called, for a group's label: ["café", "cafés"]. */
  noun: [one: string, many: string]
  height?: number | string
  borderRadius?: number
  /** The blue "you are here" dot at the centre, and a button back to it. */
  showMe?: boolean
  zoom?: number
  /** Where to open the map instead of center/zoom (e.g. where you left it). */
  camera?: MapCamera | null
  /** Called when the map settles after moving: load what's on screen from here. */
  onCameraChange?: (camera: MapCamera) => void
  selectedId?: string | null
  /** With it, tapping a pin selects it (the page shows a preview); without it, the pin's link opens. */
  onSelect?: (id: string | null) => void
  /** Opens a pin's link when there's no onSelect. */
  onOpen?: (href: string) => void
}

// MapLibre, loaded only when a map mounts.
const loadMapLibre = async () => (await import("maplibre-gl")).default
type MapLibre = Awaited<ReturnType<typeof loadMapLibre>>

/** Below this zoom the map is too crowded for names at all. */
const LABEL_MIN_ZOOM = 12
/** Unreviewed places closer than this on screen are shown as one group. */
const CLUSTER_RADIUS_PX = 30
/** From here in, every place is shown on its own (some share a building). */
const CLUSTER_MAX_ZOOM = 17

type Entry =
  | { kind: "pin"; sig: string; marker: Marker; button: HTMLButtonElement; label: HTMLSpanElement; reviewed: boolean }
  | { kind: "group"; sig: string; marker: Marker; button: HTMLButtonElement }

const pinSig = (p: MapPin) => `${p.name}|${p.score ?? ""}|${p.lat}|${p.lng}`

function pinElement(pin: MapPin, theme: MapTheme) {
  // MapLibre positions the marker element itself (position: absolute plus a
  // transform); don't override its position, or pins drift off their spot as
  // you pan and zoom. The pin sets the element's size; the name hangs below it.
  const wrap = document.createElement("div")
  Object.assign(wrap.style, { display: "flex", justifyContent: "center" })
  const button = document.createElement("button")
  button.type = "button"
  button.setAttribute("aria-label", pin.score != null ? `${pin.name}, ${pin.score.toFixed(1)}` : `${pin.name}, no reviews yet`)
  if (pin.score != null) {
    button.textContent = pin.score.toFixed(1)
    Object.assign(button.style, {
      padding: "3px 7px", borderRadius: "999px", border: "none", cursor: "pointer",
      background: theme.pin, color: theme.pinText, font: "600 12px var(--font-mono, monospace)",
      boxShadow: "0 1px 3px rgba(0,0,0,.22)", transition: "transform .15s",
    })
  } else {
    Object.assign(button.style, {
      width: "14px", height: "14px", borderRadius: "50%", cursor: "pointer", padding: "0",
      background: theme.halo, border: `2px solid ${theme.dot}`, transition: "transform .15s",
    })
  }
  const label = document.createElement("span")
  label.textContent = pin.name.length > 22 ? `${pin.name.slice(0, 21)}…` : pin.name
  Object.assign(label.style, {
    position: "absolute", top: "calc(100% + 2px)", left: "50%", transform: "translateX(-50%)",
    whiteSpace: "nowrap", pointerEvents: "none", font: "600 11px/1.2 var(--font-sans, system-ui)",
    color: theme.label, textShadow: `0 0 3px ${theme.halo}, 0 0 3px ${theme.halo}, 0 0 2px ${theme.halo}`,
  })
  wrap.append(button, label)
  return { wrap, button, label }
}

function groupElement(count: number, noun: [string, string], theme: MapTheme) {
  const button = document.createElement("button")
  button.type = "button"
  button.setAttribute("aria-label", `${count} ${count === 1 ? noun[0] : noun[1]} here, zoom in`)
  button.textContent = String(count)
  const size = count < 10 ? 26 : count < 100 ? 30 : 34
  Object.assign(button.style, {
    width: `${size}px`, height: `${size}px`, borderRadius: "50%", padding: "0", cursor: "pointer",
    background: theme.halo, color: theme.label, border: `2px solid ${theme.dot}`,
    boxShadow: `0 0 0 3px ${theme.halo}`, font: "600 12px var(--font-sans, system-ui)",
  })
  return button
}

/**
 * Places on a map (MapLibre + OpenFreeMap tiles, no API key), drawn in the
 * app's colours. Reviewed places show their score; unreviewed ones that would
 * overlap fold into a numbered group, and tapping a group zooms into it.
 * Every pin and group is a real button, so the map works with a screen reader.
 */
export default function PlacesMap({
  center, pins, theme, label: regionLabel, noun, height = 420, borderRadius = 0, showMe = true, zoom = 14.5,
  camera, onCameraChange, selectedId, onSelect, onOpen,
}: PlacesMapProps) {
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const libRef = useRef<MapLibre | null>(null)
  const [ready, setReady] = useState(false)
  const entries = useRef(new Map<string, Entry>())
  // Latest props, so the map doesn't rebuild when a parent re-renders.
  const latest = useRef({ pins, onSelect, onCameraChange, onOpen, theme, noun })
  latest.current = { pins, onSelect, onCameraChange, onOpen, theme, noun }
  const selectedRef = useRef(selectedId)
  selectedRef.current = selectedId
  // Opened fresh (no saved camera): frame you and the closest places once.
  const framed = useRef(!!camera)
  const style = useMemo(() => buildMapStyle(theme), [theme])

  /** Names that would overlap a more important one are hidden. */
  const placeLabels = () => {
    const map = mapRef.current
    if (!map) return
    const z = map.getZoom()
    const pinsShown = [...entries.current.entries()].filter((e): e is [string, Extract<Entry, { kind: "pin" }>] => e[1].kind === "pin")
    for (const [id, m] of pinsShown) {
      const selected = id === selectedRef.current
      m.label.style.fontSize = selected ? "12px" : "11px"
      m.button.style.transform = selected ? "scale(1.35)" : ""
      m.marker.getElement().style.zIndex = selected ? "3" : m.reviewed ? "2" : "1"
      m.label.style.display = selected || z >= LABEL_MIN_ZOOM ? "" : "none"
    }
    // The selected place first, then reviewed places, then the rest. Pins and
    // groups are obstacles too: a name shouldn't sit under another marker.
    const rank = (id: string, reviewed: boolean) => (id === selectedRef.current ? 0 : reviewed ? 1 : 2)
    const kept: DOMRect[] = [...entries.current.values()].map(m => m.button.getBoundingClientRect())
    for (const [id, m] of pinsShown.sort((a, b) => rank(a[0], a[1].reviewed) - rank(b[0], b[1].reviewed))) {
      if (m.label.style.display === "none") continue
      const r = m.label.getBoundingClientRect()
      const hit = kept.some(k => r.left < k.right + 4 && r.right > k.left - 4 && r.top < k.bottom + 2 && r.bottom > k.top - 2)
      if (hit && id !== selectedRef.current) m.label.style.display = "none"
      else kept.push(r)
    }
  }

  /** Work out which places are single pins and which are groups at this zoom, and update only what changed. */
  const syncMarkers = () => {
    const map = mapRef.current
    const lib = libRef.current
    if (!map || !lib) return
    const { pins: all, theme: t, noun: n } = latest.current
    const byId = new Map(all.map(p => [p.id, p]))
    const grouping = map.getZoom() < CLUSTER_MAX_ZOOM
    const { singles, clusters } = grouping
      ? clusterPoints(all.map(p => {
          const { x, y } = map.project([p.lng, p.lat])
          return { id: p.id, x, y, pinned: p.score != null || p.id === selectedRef.current }
        }), CLUSTER_RADIUS_PX)
      : { singles: all.map(p => p.id), clusters: [] }

    const wanted = new Set<string>()
    for (const id of singles) {
      const pin = byId.get(id)
      if (!pin) continue
      wanted.add(id)
      const existing = entries.current.get(id)
      if (existing?.sig === pinSig(pin)) continue
      existing?.marker.remove()
      const { wrap, button, label } = pinElement(pin, t)
      button.addEventListener("click", e => {
        e.stopPropagation()
        const { onSelect: select, onOpen: open } = latest.current
        if (select) select(pin.id)
        else open?.(pin.href)
      })
      const marker = new lib.Marker({ element: wrap, anchor: "center" }).setLngLat([pin.lng, pin.lat]).addTo(map)
      entries.current.set(id, { kind: "pin", sig: pinSig(pin), marker, button, label, reviewed: pin.score != null })
    }
    for (const c of clusters) {
      const members = c.ids.map(id => byId.get(id)).filter((p): p is MapPin => !!p)
      const at = centroid(members)
      wanted.add(c.key)
      const existing = entries.current.get(c.key)
      if (existing) { existing.marker.setLngLat([at.lng, at.lat]); continue }
      const button = groupElement(members.length, n, t)
      button.addEventListener("click", e => {
        e.stopPropagation()
        const box = new lib.LngLatBounds([members[0]!.lng, members[0]!.lat], [members[0]!.lng, members[0]!.lat])
        for (const p of members) box.extend([p.lng, p.lat])
        map.fitBounds(box, { padding: 60, maxZoom: Math.max(map.getZoom() + 2, CLUSTER_MAX_ZOOM), duration: 400 })
      })
      const marker = new lib.Marker({ element: button, anchor: "center" }).setLngLat([at.lng, at.lat]).addTo(map)
      entries.current.set(c.key, { kind: "group", sig: c.key, marker, button })
    }
    for (const [key, m] of entries.current) {
      if (!wanted.has(key)) { m.marker.remove(); entries.current.delete(key) }
    }
    placeLabels()
  }

  // The map itself, created once.
  useEffect(() => {
    let map: MapLibreMap | null = null
    let cancelled = false
    const markers = entries.current
    ;(async () => {
      const maplibregl = await loadMapLibre()
      if (cancelled || !container.current) return
      libRef.current = maplibregl
      const start = camera ?? { lat: center.lat, lng: center.lng, zoom }
      map = new maplibregl.Map({
        container: container.current,
        style,
        center: [start.lng, start.lat],
        zoom: start.zoom,
        attributionControl: { compact: true },
      })
      mapRef.current = map
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right")
      // Start the credits collapsed to an (i).
      map.once("idle", () => container.current?.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show"))
      const settled = () => {
        if (!map) return
        syncMarkers()
        const c = map.getCenter()
        const b = map.getBounds()
        latest.current.onCameraChange?.({
          lat: c.lat, lng: c.lng, zoom: map.getZoom(),
          radius: Math.round(c.distanceTo(b.getNorthEast())),
          bounds: { west: b.getWest(), south: b.getSouth(), east: b.getEast(), north: b.getNorth() },
        })
      }
      map.on("moveend", settled)
      // Tapping empty map closes the preview.
      map.on("click", e => {
        if ((e.originalEvent.target as Element | null)?.closest?.(".maplibregl-marker")) return
        latest.current.onSelect?.(null)
      })
      if (showMe) {
        const me = document.createElement("span")
        Object.assign(me.style, { width: "14px", height: "14px", borderRadius: "50%", background: "#3b82f6", border: "3px solid #fff", boxShadow: "0 0 0 1px rgba(0,0,0,.15)" })
        new maplibregl.Marker({ element: me }).setLngLat([center.lng, center.lat]).addTo(map)
      }
      setReady(true)
      // Where it opened counts as a camera too, so what's on screen loads straight away.
      settled()
    })()
    return () => {
      cancelled = true
      markers.clear()
      map?.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the camera props only set where the map opens
  }, [center.lat, center.lng, showMe])

  // Pins, synced whenever the list changes (more loaded, or another tab).
  useEffect(() => {
    const map = mapRef.current
    const lib = libRef.current
    if (!ready || !map || !lib) return
    syncMarkers()
    if (!framed.current && showMe && pins.length > 0) {
      framed.current = true
      // Pins arrive nearest first.
      const box = new lib.LngLatBounds([center.lng, center.lat], [center.lng, center.lat])
      for (const p of pins.slice(0, 8)) box.extend([p.lng, p.lat])
      map.fitBounds(box, { padding: { top: 40, bottom: 110, left: 40, right: 50 }, maxZoom: 16, duration: 0 })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- syncMarkers reads the latest pins itself
  }, [pins, ready])

  // Highlight the selected pin (pulling it out of any group) and bring it into view.
  useEffect(() => {
    syncMarkers()
    const map = mapRef.current
    const pin = pins.find(p => p.id === selectedId)
    if (!map || !pin) return
    // A little above the middle, so the preview card doesn't cover it.
    map.easeTo({ center: [pin.lng, pin.lat], offset: [0, -60], duration: 350 })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the selection changes
  }, [selectedId, ready])

  const backToYou = () => {
    const map = mapRef.current
    if (map) map.easeTo({ center: [center.lng, center.lat], zoom: Math.max(map.getZoom(), zoom), duration: 400 })
  }

  return (
    <div role="region" aria-label={regionLabel} style={{ position: "relative", height, borderRadius, overflow: "hidden", background: theme.background }}>
      <div ref={container} style={{ position: "absolute", inset: 0 }} />
      {showMe && ready && (
        <button type="button" aria-label="Back to where you are" onClick={backToYou}
          style={{
            position: "absolute", top: 10, left: 10, zIndex: 2, width: 36, height: 36, borderRadius: 6, cursor: "pointer",
            border: "none", background: "#fff", boxShadow: "0 0 0 2px rgba(0,0,0,.1)", display: "grid", placeItems: "center",
          }}>
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke={theme.label} strokeWidth="2" strokeLinecap="round">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
          </svg>
        </button>
      )}
    </div>
  )
}
