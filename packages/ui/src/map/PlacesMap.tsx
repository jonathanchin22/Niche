"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import type { Map as MapLibreMap, Marker } from "maplibre-gl"
import "maplibre-gl/dist/maplibre-gl.css"
import "./places-map.css"
import { centroid, clusterPoints, crowdedScores } from "./cluster"
import { INTRO_MS, introEase, planIntro } from "./intro"
import { buildMapStyle } from "./style"
import type { MapTheme } from "./theme"

/** A pin: reviewed places show their score; unreviewed ones a quiet dot. */
export interface MapPin { id: string; name: string; lat: number; lng: number; score: number | null; href: string
  /** A few words for its speech bubble during the opening. */
  quote?: string
  /** Drawn small and faint until someone reviews it (big chains). */
  quiet?: boolean
}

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
  /** Names show from this zoom in. */
  labelZoom?: number
  /** Space at the bottom covered by a card or menu, in pixels. */
  coveredBelow?: number
  /** Hides the +/− buttons (pinch and scroll still zoom). */
  bare?: boolean
  /**
   * Plays the opening once the pins are in: from `zoom` at `center`, out to
   * `toZoom`, places landing as they come into view. Clearing it skips to the end.
   */
  intro?: { toZoom: number; ms?: number } | null
  onIntroEnd?: () => void
  /** The map can't be drawn here (no WebGL): show a list instead. */
  onUnavailable?: () => void
}

// MapLibre, loaded only when a map mounts.
const loadMapLibre = async () => (await import("maplibre-gl")).default
type MapLibre = Awaited<ReturnType<typeof loadMapLibre>>

/** Below this zoom the map is too crowded for names at all. */
const LABEL_MIN_ZOOM = 12
/** Unreviewed places closer than this on screen are shown as one group. */
const CLUSTER_RADIUS_PX = 30
/** The apps' own marks are smaller than the rings, so they can sit closer. */
const MARK_CLUSTER_RADIUS_PX = 19
/** From here in, every place is shown on its own (some share a building). */
const CLUSTER_MAX_ZOOM = 17

type Entry =
  | { kind: "pin"; sig: string; marker: Marker; button: HTMLButtonElement; label: HTMLSpanElement; reviewed: boolean }
  | { kind: "group"; sig: string; marker: Marker; button: HTMLButtonElement }

const pinSig = (p: MapPin) => `${p.name}|${p.score ?? ""}|${p.lat}|${p.lng}|${p.quiet ? "q" : ""}`

const MARKS = {
  ring: "",
  pearl: '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="currentColor"/><circle cx="5.8" cy="5.6" r="1.7" fill="#fff" opacity=".7"/></svg>',
  bean: '<svg width="18" height="16" viewBox="0 0 18 16" aria-hidden="true"><g transform="rotate(-34 9 8)"><ellipse cx="9" cy="8" rx="8" ry="5.8" fill="currentColor"/><path d="M1.6 8.6 Q5.5 10.4 9 8 T16.4 7.4" fill="none" stroke="var(--pm-halo)" stroke-width="1.5"/></g></svg>',
} as const

const pick = ({ x, y }: { x: number; y: number }) => ({ x, y })

/** A few words beside a place as it lands. */
function bubbleElement(pin: MapPin) {
  const el = document.createElement("div")
  el.className = "pm-bubble"
  const inner = document.createElement("div")
  const name = document.createElement("b")
  name.textContent = pin.name
  const words = document.createElement("span")
  const quote = pin.quote ?? ""
  words.textContent = quote.length > 34 ? `${quote.slice(0, 32).trim()}…` : quote
  inner.append(name, words)
  el.append(inner)
  return el
}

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
    button.textContent = theme.scoreFont && pin.score >= 9.95 ? "10" : pin.score.toFixed(1)
    if (theme.scoreFont) button.className = "pm-score"
    Object.assign(button.style, theme.scoreFont
      ? {
          padding: "1px 11px 2px", borderRadius: "999px", border: `2px solid ${theme.pinText}`, cursor: "pointer",
          background: theme.pin, color: theme.pinText, font: `italic 400 20px/1.35 ${theme.scoreFont}`, transition: "transform .15s, background .15s",
        }
      : {
          padding: "3px 7px", borderRadius: "999px", border: "none", cursor: "pointer",
          background: theme.pin, color: theme.pinText, font: "600 12px var(--font-mono, monospace)",
          boxShadow: "0 1px 3px rgba(0,0,0,.22)", transition: "transform .15s",
        })
  } else if (theme.mark && theme.mark !== "ring") {
    button.className = pin.quiet ? "pm-mark pm-quiet" : "pm-mark"
    button.style.color = pin.quiet ? theme.dot : theme.pin
    button.style.setProperty("--pm-halo", theme.halo)
    button.innerHTML = MARKS[pin.quiet ? "ring" : theme.mark]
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
  if (theme.mark && theme.mark !== "ring") {
    button.className = "pm-group"
    Object.assign(button.style, { width: `${size}px`, height: `${size}px`, background: theme.halo, color: theme.pin })
    return button
  }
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
  camera, onCameraChange, selectedId, onSelect, onOpen, labelZoom = LABEL_MIN_ZOOM, coveredBelow = 0, bare = false,
  intro = null, onIntroEnd, onUnavailable,
}: PlacesMapProps) {
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const libRef = useRef<MapLibre | null>(null)
  const [ready, setReady] = useState(false)
  const entries = useRef(new Map<string, Entry>())
  // Latest props, so the map doesn't rebuild when a parent re-renders.
  const latest = useRef({ pins, onSelect, onCameraChange, onOpen, onIntroEnd, onUnavailable, theme, noun, labelZoom })
  latest.current = { pins, onSelect, onCameraChange, onOpen, onIntroEnd, onUnavailable, theme, noun, labelZoom }
  // While the opening plays: the places it shows, and how to end it. `heading` outlives a skip that comes before the map is up.
  const heading = useRef<number | null>(null)
  if (intro) heading.current = intro.toZoom
  const opening = useRef<{ ids: string[]; playing: boolean; end: () => void } | null>(null)
  const opened = useRef(false)
  const selectedRef = useRef(selectedId)
  selectedRef.current = selectedId
  // Opened fresh (no saved camera): frame you and the closest places once.
  const framed = useRef(!!camera)
  const style = useMemo(() => buildMapStyle(theme), [theme])

  /** Shrinks score pins that would cover a better one. Runs as the map moves, so it only reads positions. */
  const tuckScores = () => {
    const map = mapRef.current
    if (!map || !latest.current.theme.scoreFont) return
    const byId = new Map(latest.current.pins.map(p => [p.id, p]))
    const scored = [...entries.current].flatMap(([id, m]) => {
      const pin = byId.get(id)
      if (m.kind !== "pin" || pin?.score == null || m.marker.getElement().classList.contains("pm-waiting")) return []
      return [{ id, score: pin.score, ...pick(map.project([pin.lng, pin.lat])) }]
    })
    const crowded = crowdedScores(scored, selectedRef.current ?? null)
    for (const { id } of scored) {
      const m = entries.current.get(id)
      if (m?.kind !== "pin") continue
      m.button.classList.toggle("pm-tucked", crowded.has(id))
      m.marker.getElement().classList.toggle("pm-under", crowded.has(id))
    }
  }

  /** Names that would overlap a more important one are hidden. */
  const placeLabels = () => {
    const map = mapRef.current
    if (!map) return
    tuckScores()
    const z = map.getZoom()
    const pinsShown = [...entries.current.entries()].filter((e): e is [string, Extract<Entry, { kind: "pin" }>] => e[1].kind === "pin")
    for (const [id, m] of pinsShown) {
      const selected = id === selectedRef.current
      m.label.style.fontSize = selected ? "12px" : "11px"
      m.button.style.transform = selected ? "scale(1.35)" : ""
      if (m.reviewed) m.button.style.background = selected ? latest.current.theme.pinActive ?? latest.current.theme.pin : latest.current.theme.pin
      m.marker.getElement().style.zIndex = selected ? "3" : m.reviewed ? "2" : "1"
      m.label.style.display = selected || (z >= latest.current.labelZoom && !opening.current) ? "" : "none"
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
    const { singles, clusters } = opening.current ? { singles: opening.current.ids, clusters: [] } : grouping
      ? clusterPoints(all.map(p => {
          const { x, y } = map.project([p.lng, p.lat])
          return { id: p.id, x, y, pinned: p.score != null || p.id === selectedRef.current }
        }), t.mark && t.mark !== "ring" ? MARK_CLUSTER_RADIUS_PX : CLUSTER_RADIUS_PX)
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
      try {
        map = new maplibregl.Map({
          container: container.current,
          style,
          center: [start.lng, start.lat],
          zoom: start.zoom,
          attributionControl: { compact: true },
        })
      } catch {
        latest.current.onUnavailable?.()
        return
      }
      mapRef.current = map
      if (!bare) map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right")
      // Start the credits collapsed to an (i).
      map.once("idle", () => container.current?.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show"))
      const settled = () => {
        if (!map) return
        // The opening's own move, or a finger on the map, ends the opening.
        if (opening.current) { opening.current.end(); return }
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
      map.on("move", tuckScores)
      // Tapping empty map closes the preview.
      map.on("click", e => {
        if ((e.originalEvent.target as Element | null)?.closest?.(".maplibregl-marker")) return
        latest.current.onSelect?.(null)
      })
      if (showMe) {
        const me = document.createElement("span")
        if (bare) me.className = "pm-you"
        else Object.assign(me.style, { width: "14px", height: "14px", borderRadius: "50%", background: "#3b82f6", border: "3px solid #fff", boxShadow: "0 0 0 1px rgba(0,0,0,.15)" })
        new maplibregl.Marker({ element: me }).setLngLat([center.lng, center.lat]).addTo(map)
      }
      setReady(true)
      // Where it opened counts as a camera too, so what's on screen loads straight away.
      settled()
    })()
    return () => {
      cancelled = true
      opening.current = null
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
    if (opening.current) return
    syncMarkers()
    if (!framed.current && !intro && showMe && pins.length > 0) {
      framed.current = true
      // Pins arrive nearest first.
      const box = new lib.LngLatBounds([center.lng, center.lat], [center.lng, center.lat])
      for (const p of pins.slice(0, 8)) box.extend([p.lng, p.lat])
      map.fitBounds(box, { padding: { top: 40, bottom: 110, left: 40, right: 50 }, maxZoom: 16, duration: 0 })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- syncMarkers reads the latest pins itself
  }, [pins, ready])

  // The opening. Runs once, when it's asked for and the map is up.
  useEffect(() => {
    const map = mapRef.current
    const lib = libRef.current
    if (!ready || !map || !lib) return
    if (!intro) {
      // Skipped: go straight to where it was heading.
      if (opening.current) opening.current.end()
      else if (heading.current != null && !opened.current) {
        opened.current = framed.current = true
        map.jumpTo({ center: [center.lng, center.lat], zoom: heading.current, padding: { top: 0, left: 0, right: 0, bottom: coveredBelow } })
        latest.current.onIntroEnd?.()
      }
      return
    }
    if (opened.current) return
    opened.current = framed.current = true
    const { toZoom, ms = INTRO_MS } = intro
    const from = { lat: center.lat, lng: center.lng }
    const { width, height: h } = map.getContainer().getBoundingClientRect()
    const byId = new Map(latest.current.pins.map(p => [p.id, p]))
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const plan = calm ? [] : planIntro(latest.current.pins, from, { fromZoom: map.getZoom(), toZoom, edgePx: Math.min(width * 0.42, h * 0.33), ms })
    const timers: ReturnType<typeof setTimeout>[] = []
    const bubbles: { marker: Marker; el: HTMLElement }[] = []
    const names = style.layers.filter(l => l.type === "symbol").map(l => l.id)
    const showNames = (on: boolean) => {
      for (const id of names) if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", on ? "visible" : "none")
    }

    const end = () => {
      if (!opening.current) return
      opening.current = null
      timers.forEach(clearTimeout)
      bubbles.forEach(b => b.marker.remove())
      for (const m of entries.current.values()) m.marker.getElement().classList.remove("pm-waiting")
      showNames(true)
      map.jumpTo({ center: [from.lng, from.lat], zoom: toZoom, bearing: 0, padding: { top: 0, left: 0, right: 0, bottom: coveredBelow } })
      latest.current.onIntroEnd?.()
    }
    const speak = (pin: MapPin) => {
      const at = map.project([pin.lng, pin.lat])
      const el = bubbleElement(pin)
      const half = 96
      const shift = Math.min(Math.max(at.x, half + 8), width - half - 8) - at.x
      const above = at.y > 170
      el.classList.toggle("pm-below", !above)
      el.style.setProperty("--pm-shift", `${-shift}px`)
      if (theme.quoteFont) el.style.setProperty("--pm-quote", theme.quoteFont)
      const marker = new lib.Marker({ element: el, anchor: above ? "bottom" : "top", offset: [shift, above ? -18 : 18] })
        .setLngLat([pin.lng, pin.lat]).addTo(map)
      // No room next to one that's still talking: stay quiet.
      const box = el.getBoundingClientRect()
      const busy = bubbles.some(({ el: other }) => {
        const o = other.getBoundingClientRect()
        return other.isConnected && box.left < o.right + 4 && box.right > o.left - 4 && box.top < o.bottom + 4 && box.bottom > o.top - 4
      })
      if (busy) { marker.remove(); return }
      bubbles.push({ marker, el })
      timers.push(setTimeout(() => marker.remove(), 1500))
    }
    const play = () => {
      if (!opening.current || opening.current.playing) return
      opening.current.playing = true
      if (calm) { end(); return }
      opening.current.ids = plan.map(p => p.id)
      showNames(false)
      syncMarkers()
      for (const p of plan) {
        const el = entries.current.get(p.id)?.marker.getElement()
        const pin = byId.get(p.id)
        if (!el || !pin) continue
        el.classList.add("pm-waiting")
        timers.push(setTimeout(() => { el.classList.remove("pm-waiting"); el.classList.add("pm-landing") }, p.at))
        if (p.speaks && pin.quote) timers.push(setTimeout(() => speak(pin), p.at + 180))
      }
      map.easeTo({ center: [from.lng, from.lat], zoom: toZoom, bearing: 0, duration: ms, easing: introEase, padding: { top: 0, left: 0, right: 0, bottom: coveredBelow } })
    }
    // Start once the streets are drawn, but don't keep anyone waiting for slow tiles.
    map.jumpTo({ bearing: -11 })
    opening.current = { ids: [], playing: false, end }
    syncMarkers()
    map.once("idle", play)
    map.triggerRepaint()
    const late = setTimeout(play, 2500)
    return () => { clearTimeout(late); map.off("idle", play) }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- plays once; the rest is read when it starts
  }, [intro, ready])

  // Highlight the selected pin (pulling it out of any group) and bring it into view.
  useEffect(() => {
    if (opening.current) return
    syncMarkers()
    const map = mapRef.current
    const pin = pins.find(p => p.id === selectedId)
    if (!map || !pin) return
    // A little above the middle, so the preview card doesn't cover it.
    map.easeTo({ center: [pin.lng, pin.lat], offset: [0, coveredBelow ? 0 : -60], padding: { top: 0, left: 0, right: 0, bottom: coveredBelow }, duration: 350 })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the selection changes
  }, [selectedId, ready])

  const backToYou = () => {
    const map = mapRef.current
    if (map) map.easeTo({ center: [center.lng, center.lat], zoom: bare ? map.getZoom() : Math.max(map.getZoom(), zoom), duration: 400 })
  }

  return (
    <div role="region" aria-label={regionLabel} style={{ position: "relative", height, borderRadius, overflow: "hidden", background: theme.background }}>
      <div ref={container} style={{ position: "absolute", inset: 0 }} />
      {showMe && ready && !intro && (
        <button type="button" aria-label="Back to where you are" onClick={backToYou} className={bare ? "pm-locate" : undefined}
          style={bare ? { bottom: coveredBelow + 12 } : {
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
