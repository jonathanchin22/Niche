"use client"

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react"
import type { GeoJSONSource, Map as MapLibreMap, Marker } from "maplibre-gl"
import "maplibre-gl/dist/maplibre-gl.css"
import "./places-map.css"
import { centroid, clusterPoints, clearEdge, nestleScores, scoreRadius } from "./cluster"
import { EDGE_REACH_M, edgePoint } from "./edge"
import { INTRO_MS, introEase, planIntro } from "./intro"
import { nameBox, placeNames, shortName, tilesOver, type NamedPin, type Obstacle } from "./names"
import { TAKEN, TAKEN_PX, buildMapStyle } from "./style"
import type { MapTheme } from "./theme"

/** A pin: reviewed places show their score; unreviewed ones a quiet dot. */
export interface MapPin { id: string; name: string; lat: number; lng: number; score: number | null; href: string
  /** Left off the end of its name on the map: "Ding Tea - Tustin" is "Ding Tea". */
  city?: string
  /** A few words for its speech bubble during the opening. */
  quote?: string
  /** Drawn small and faint until someone reviews it (big chains). */
  quiet?: boolean
  /** Calls you over, with these few words: a slow wave around it or, while it's out of view, rolling in from that edge of the map with a pointer. One pin at most. */
  callout?: string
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
  /** Somewhere to move to, e.g. a searched city. A new object moves the map again. */
  focus?: { lat: number; lng: number; zoom: number } | null
  /** Names show from this zoom in. */
  labelZoom?: number
  /** Space at the bottom covered by a card or menu, in pixels. */
  coveredBelow?: number
  /** Space at the top covered by a search bar, in pixels. */
  coveredAbove?: number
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
/** The apps' own marks may just touch before they fold into a group. */
const MARK_CLUSTER_RADIUS_PX = 24
const MARK_RADIUS_PX = 11
/** The best places on screen send out rings: this good, and at most this many. */
const GLOW_FROM = 8
const GLOW_MAX = 5
/** Half the width the pointer's words may need. */
const EDGE_WORDS_PX = 50
/** From here in, every place is shown on its own (some share a building). */
const CLUSTER_MAX_ZOOM = 17

type Entry =
  | { kind: "pin"; sig: string; marker: Marker; button: HTMLButtonElement; label: HTMLSpanElement; reviewed: boolean; more: HTMLButtonElement | null }
  | { kind: "group"; sig: string; marker: Marker; button: HTMLButtonElement; at: { lat: number; lng: number }; r: number }

const pinSig = (p: MapPin) => `${p.name}|${p.score ?? ""}|${p.lat}|${p.lng}|${p.quiet ? "q" : ""}|${p.callout ?? ""}`

const MARKS = {
  ring: "",
  pearl: '<svg width="23" height="23" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="currentColor"/><circle cx="5.8" cy="5.6" r="1.7" fill="#fff" opacity=".7"/></svg>',
  bean: '<svg width="27" height="24" viewBox="0 0 18 16" aria-hidden="true"><g transform="rotate(-34 9 8)"><ellipse cx="9" cy="8" rx="8" ry="5.8" fill="currentColor"/><path d="M1.6 8.6 Q5.5 10.4 9 8 T16.4 7.4" fill="none" stroke="var(--pm-halo)" stroke-width="1.5"/></g></svg>',
} as const

function pixel(map: MapLibreMap, at: { lat: number; lng: number }) {
  const { x, y } = map.project([at.lng, at.lat])
  return { x, y }
}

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

/** A name beside a pin. Hidden until placeNames finds it room. */
function nameElement(name: string, theme: MapTheme, rated: boolean) {
  const label = document.createElement("span")
  label.className = rated ? "pm-name pm-name-rated" : "pm-name"
  label.textContent = name.length > 24 ? `${name.slice(0, 23).trim()}…` : name
  label.style.color = theme.name ?? theme.label
  label.style.setProperty("--pm-halo", theme.halo)
  return label
}

function pinElement(pin: MapPin, theme: MapTheme) {
  // MapLibre positions the marker element itself (position: absolute plus a
  // transform); don't override its position, or pins drift off their spot as
  // you pan and zoom. The pin sets the element's size; the name hangs below it.
  const wrap = document.createElement("div")
  wrap.setAttribute("role", "group")
  wrap.setAttribute("aria-label", pin.name)
  Object.assign(wrap.style, { display: "flex", justifyContent: "center" })
  const button = document.createElement("button")
  button.type = "button"
  button.setAttribute("aria-label", pin.score != null ? `${pin.name}, ${pin.score.toFixed(1)}` : `${pin.name}, no reviews yet`)
  if (pin.score != null) {
    button.textContent = theme.scoreFont && pin.score >= 9.95 ? "10" : pin.score.toFixed(1)
    if (theme.scoreFont) button.className = "pm-score"
    if (theme.scoreFont) {
      button.style.setProperty("--pm-r", `${scoreRadius(pin.score)}px`)
      button.style.setProperty("--pm-font", theme.scoreFont)
      button.style.setProperty("--pm-halo", theme.halo)
      button.style.color = theme.pinText
      button.style.background = theme.pin
      wrap.style.color = theme.pinActive ?? theme.pin
    } else {
      Object.assign(button.style, {
        padding: "3px 7px", borderRadius: "999px", border: "none", cursor: "pointer",
        background: theme.pin, color: theme.pinText, font: "600 12px var(--font-mono, monospace)",
        boxShadow: "0 1px 3px rgba(0,0,0,.22)", transition: "transform .15s",
      })
    }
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
  const label = nameElement(shortName(pin.name, pin.city), theme, pin.score != null || !!pin.callout)
  if (pin.callout) {
    const tag = document.createElement("span")
    tag.className = "pm-tag"
    tag.textContent = pin.callout
    label.prepend(tag)
    const wave = document.createElement("span")
    wave.className = "pm-wave"
    wave.style.color = theme.pinActive ?? theme.pin
    wave.append(...[0, 1, 2].map(() => document.createElement("i")))
    wrap.classList.add("pm-calling")
    wrap.append(wave)
  }
  wrap.append(button, label)
  return { wrap, button, label }
}

const groupRadius = (count: number) => (count < 10 ? 15 : count < 100 ? 17 : 19)

function groupElement(count: number, noun: [string, string], theme: MapTheme) {
  const button = document.createElement("button")
  button.type = "button"
  button.setAttribute("aria-label", `${count} ${count === 1 ? noun[0] : noun[1]} here, zoom in`)
  button.textContent = String(count)
  const size = groupRadius(count) * 2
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
  camera, onCameraChange, selectedId, onSelect, onOpen, labelZoom = LABEL_MIN_ZOOM, coveredBelow = 0, coveredAbove = 0, bare = false, focus = null,
  intro = null, onIntroEnd, onUnavailable,
}: PlacesMapProps) {
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const libRef = useRef<MapLibre | null>(null)
  const [ready, setReady] = useState(false)
  const entries = useRef(new Map<string, Entry>())
  // Latest props, so the map doesn't rebuild when a parent re-renders.
  const latest = useRef({ pins, onSelect, onCameraChange, onOpen, onIntroEnd, onUnavailable, theme, noun, labelZoom, coveredAbove, coveredBelow })
  latest.current = { pins, onSelect, onCameraChange, onOpen, onIntroEnd, onUnavailable, theme, noun, labelZoom, coveredAbove, coveredBelow }
  // While the opening plays: the places it shows, and how to end it. `heading` outlives a skip that comes before the map is up.
  const heading = useRef<number | null>(null)
  if (intro) heading.current = intro.toZoom
  const opening = useRef<{ ids: string[]; playing: boolean; end: () => void } | null>(null)
  const opened = useRef(false)
  const selectedRef = useRef(selectedId)
  selectedRef.current = selectedId
  // Opened fresh (no saved camera): frame you and the closest places once.
  const framed = useRef(!!camera)
  const youAt = useRef<{ lat: number; lng: number } | null>(null)
  youAt.current = showMe ? { lat: center.lat, lng: center.lng } : null
  const arrangedAt = useRef(0)
  const pointer = useRef<HTMLButtonElement>(null)
  const calling = pins.find(p => p.callout)
  const style = useMemo(() => buildMapStyle(theme), [theme])

  /**
   * Fits scores and names to the space on screen: neighbours sit side by side, the
   * best places glow, and names go wherever they fit. Reads positions from the
   * map, not the page, so it's cheap enough to run while you zoom.
   */
  const arrange = () => {
    const map = mapRef.current
    if (!map) return
    const { pins: all, theme: t, labelZoom: namesFrom } = latest.current
    const chosen = selectedRef.current ?? null
    const byId = new Map(all.map(p => [p.id, p]))
    const big = !!t.scoreFont
    const shown = [...entries.current].flatMap(([id, m]) => {
      const pin = byId.get(id)
      if (m.kind !== "pin" || !pin || m.marker.getElement().classList.contains("pm-waiting")) return []
      return [{ id, m, pin, ...pixel(map, pin) }]
    })
    const scores = shown.flatMap(({ id, m, pin, x, y }) => (pin.score == null ? [] : [{ id, x, y, score: pin.score, r: big ? scoreRadius(pin.score) : 14, name: { w: m.label.offsetWidth, h: m.label.offsetHeight } }]))
    const callingId = all.find(p => p.callout)?.id
    const { clientWidth: width, clientHeight: height } = map.getContainer()
    const screen = { width, height, coveredAbove: latest.current.coveredAbove, coveredBelow: latest.current.coveredBelow }
    const { at: spots, folded } = nestleScores(big ? scores : [], [chosen, callingId].filter((id): id is string => !!id), { screen, maxRoll: map.getZoom() >= CLUSTER_MAX_ZOOM ? Infinity : undefined })
    const glowing = new Set(big
      ? scores.filter(p => p.score >= GLOW_FROM && p.id !== callingId && spots.has(p.id) && p.x > 0 && p.y > 0 && p.x < width && p.y < height)
          .sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1)).slice(0, GLOW_MAX).map(p => p.id)
      : [])

    const named: NamedPin[] = []
    const obstacles: Obstacle[] = []
    if (youAt.current) obstacles.push({ ...pixel(map, youAt.current), r: 11 })
    const zoomNow = map.getZoom()
    for (const { id, m, pin, ...real } of shown) {
      const spot = spots.get(id)
      const hidden = big && pin.score != null && !spot
      const { x, y } = spot ?? real
      const selected = id === chosen
      const rated = pin.score != null
      const el = m.marker.getElement()
      if (rated && big) {
        el.classList.toggle("pm-folded", hidden)
        el.style.translate = `${Math.round(x - real.x)}px ${Math.round(y - real.y)}px`
        const behind = folded.get(id) ?? []
        showMore(m, behind, behind.length > 0 ? clearEdge({ x, y, r: scoreRadius(pin.score!) }, scores.flatMap(o => { const at = spots.get(o.id); return at && o.id !== id ? [{ ...at, r: o.r }] : [] })) : null)
        m.button.style.background = selected ? t.pinActive ?? t.pin : t.pin
        el.classList.toggle("pm-glow", glowing.has(id))
      }
      m.button.style.transform = selected ? (rated && big ? "scale(1.12)" : "scale(1.35)") : ""
      if (hidden) { m.label.dataset.side = ""; continue }
      el.style.zIndex = selected ? "4" : rated ? "3" : "2"
      const r = rated ? (big ? scoreRadius(pin.score!) : 14) : pin.quiet ? 5 : big ? MARK_RADIUS_PX : 8
      m.label.style.setProperty("--pm-off", `${r}px`)
      obstacles.push({ x, y, r, minor: !rated && !selected && !pin.callout })
      if (!opening.current && (selected || rated || pin.callout || zoomNow >= namesFrom)) {
        named.push({ id, x, y, r, overMinor: rated || !!pin.callout, w: m.label.offsetWidth, h: m.label.offsetHeight, rank: selected ? 0 : pin.callout ? 0.5 : rated ? 11 - pin.score! : pin.quiet ? 30 : 20 })
      }
    }
    for (const m of entries.current.values()) {
      if (m.kind !== "group") continue
      const { x, y } = pixel(map, m.at)
      obstacles.push({ x, y, r: m.r, minor: true })
    }
    const sides = placeNames(named, obstacles, screen)
    for (const [id, m] of entries.current) if (m.kind === "pin") m.label.dataset.side = sides.get(id) ?? ""

    // The map's own names keep clear of all that; worked out again once it's still.
    const taken = map.isMoving() ? undefined : map.getSource<GeoJSONSource>(TAKEN)
    taken?.setData({
      type: "FeatureCollection",
      features: tilesOver([
        ...obstacles.map(o => ({ left: o.x - o.r, right: o.x + o.r, top: o.y - o.r, bottom: o.y + o.r })),
        ...named.flatMap(n => { const side = sides.get(n.id); return side ? [nameBox(n, side)] : [] }),
      ], TAKEN_PX).map(({ x, y }) => {
        const { lng, lat } = map.unproject([x, y])
        return { type: "Feature" as const, properties: {}, geometry: { type: "Point" as const, coordinates: [lng, lat] } }
      }),
    })
  }

  /** Keeps the pointer at the edge of the map aimed at the pin that's calling. */
  const point = () => {
    const map = mapRef.current
    const lib = libRef.current
    const el = pointer.current
    if (!map || !el) return
    const pin = latest.current.pins.find(p => p.callout)
    const { clientWidth: right, clientHeight: height } = map.getContainer()
    const at = pin && lib && map.getCenter().distanceTo(new lib.LngLat(pin.lng, pin.lat)) < EDGE_REACH_M
      ? edgePoint(pixel(map, pin), { left: 0, right, top: latest.current.coveredAbove, bottom: height - latest.current.coveredBelow })
      : null
    el.hidden = !at
    // One wave at a time: from the edge, or from the pin once it's clear of what covers the map.
    map.getContainer().classList.toggle("pm-pointing", !!at)
    if (!at) return
    el.style.transform = `translate(${at.x}px, ${at.y}px)`
    el.style.setProperty("--pm-aim", `${at.angle}deg`)
    // Its words stay on the screen when it's hard against a side.
    el.style.setProperty("--pm-shift", `${Math.min(Math.max(at.x, EDGE_WORDS_PX), right - EDGE_WORDS_PX) - at.x}px`)
  }

  /** "+2" on a score that others fold in behind; tapping it zooms in until they come apart. */
  const showMore = (m: Extract<Entry, { kind: "pin" }>, ids: string[], edge: { x: number; y: number } | null) => {
    if (!edge) { m.more?.remove(); m.more = null; return }
    if (!m.more) {
      const { theme: t } = latest.current
      const more = document.createElement("button")
      more.type = "button"
      more.className = "pm-more"
      Object.assign(more.style, { color: t.pin })
      more.style.setProperty("--pm-halo", t.halo)
      more.append(document.createElement("span"))
      more.addEventListener("click", e => {
        e.stopPropagation()
        const at = m.marker.getLngLat()
        mapRef.current?.easeTo({ center: [at.lng, at.lat], zoom: mapRef.current.getZoom() + 2, duration: 450 })
      })
      m.marker.getElement().append(more)
      m.more = more
    }
    m.more.style.translate = `${Math.round(edge.x)}px ${Math.round(edge.y)}px`
    m.more.firstElementChild!.textContent = `+${ids.length}`
    m.more.setAttribute("aria-label", `${ids.length} more rated ${latest.current.noun[ids.length === 1 ? 0 : 1]} here, zoom in`)
  }

  /** While the map moves: at most every 120 ms. */
  const arrangeSoon = () => {
    const now = performance.now()
    if (now - arrangedAt.current < 120) return
    arrangedAt.current = now
    arrange()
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
          return { id: p.id, ...pixel(map, p), pinned: p.score != null || !!p.callout || p.id === selectedRef.current }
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
      entries.current.set(id, { kind: "pin", sig: pinSig(pin), marker, button, label, reviewed: pin.score != null, more: null })
    }
    for (const c of clusters) {
      const members = c.ids.map(id => byId.get(id)).filter((p): p is MapPin => !!p)
      const at = centroid(members)
      wanted.add(c.key)
      const existing = entries.current.get(c.key)
      if (existing) continue
      const button = groupElement(members.length, n, t)
      button.addEventListener("click", e => {
        e.stopPropagation()
        const box = new lib.LngLatBounds([members[0]!.lng, members[0]!.lat], [members[0]!.lng, members[0]!.lat])
        for (const p of members) box.extend([p.lng, p.lat])
        map.fitBounds(box, { padding: 60, maxZoom: Math.max(map.getZoom() + 2, CLUSTER_MAX_ZOOM), duration: 400 })
      })
      const wrap = document.createElement("div")
      wrap.setAttribute("role", "group")
      wrap.setAttribute("aria-label", members.map(p => p.name).join(", "))
      Object.assign(wrap.style, { display: "flex", justifyContent: "center" })
      wrap.append(button)
      const marker = new lib.Marker({ element: wrap, anchor: "center" }).setLngLat([at.lng, at.lat]).addTo(map)
      entries.current.set(c.key, { kind: "group", sig: c.key, marker, button, at, r: groupRadius(members.length) })
    }
    for (const [key, m] of entries.current) {
      if (!wanted.has(key)) { m.marker.remove(); entries.current.delete(key) }
    }
    arrange()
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
      map.on("styleimagemissing", ({ id }) => {
        if (id === TAKEN && !map?.hasImage(TAKEN)) map?.addImage(TAKEN, { width: TAKEN_PX, height: TAKEN_PX, data: new Uint8Array(TAKEN_PX * TAKEN_PX * 4) })
      })
      map.once("load", arrange)
      map.on("moveend", settled)
      map.on("move", arrangeSoon)
      map.on("move", point)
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

  // Aim the pointer again when what it points at, or the room it has, changes.
  useEffect(() => {
    if (ready) point()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- point reads the latest pins itself
  }, [calling?.id, ready, intro, coveredAbove, coveredBelow])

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
      const marker = new lib.Marker({ element: el, anchor: above ? "bottom" : "top", offset: [shift, (above ? -1 : 1) * ((pin.score == null ? MARK_RADIUS_PX : scoreRadius(pin.score)) + 7)] })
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

  // Go somewhere else: glide if it's close, jump if it's another city.
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map || !focus) return
    const c = map.getCenter()
    const target = { center: [focus.lng, focus.lat] as [number, number], zoom: focus.zoom, padding: { top: 0, left: 0, right: 0, bottom: coveredBelow } }
    if (Math.hypot(c.lat - focus.lat, c.lng - focus.lng) < 0.15) map.easeTo({ ...target, duration: 700 })
    else map.jumpTo(target)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- moves only when asked to
  }, [focus, ready])

  /** Flies to the pin that's calling, and picks it on arrival (unless you've taken the map elsewhere on the way). */
  const goToCalling = () => {
    const map = mapRef.current
    if (!map || !calling) return
    opening.current?.end()
    map.stop()
    map.once("moveend", () => {
      if (map.getBounds().contains([calling.lng, calling.lat])) latest.current.onSelect?.(calling.id)
    })
    map.flyTo({ center: [calling.lng, calling.lat], zoom: Math.max(map.getZoom(), 14), duration: 1800, padding: { top: 0, left: 0, right: 0, bottom: coveredBelow } })
  }

  const backToYou = () => {
    const map = mapRef.current
    if (map) map.easeTo({ center: [center.lng, center.lat], zoom: bare ? map.getZoom() : Math.max(map.getZoom(), zoom), duration: 400 })
  }

  return (
    <div role="region" aria-label={regionLabel} style={{ position: "relative", height, borderRadius, overflow: "hidden", background: theme.background }}>
      <div ref={container} style={{ position: "absolute", inset: 0 }} />
      {calling && ready && (
        <button ref={pointer} type="button" hidden className="pm-edge" onClick={goToCalling} aria-label={`${calling.callout} ${calling.name}, off the map. Go there`}
          style={{ color: theme.pinActive ?? theme.pin }}>
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 10h12M11 5l5 5-5 5" /></svg>
          <span className="pm-wave" aria-hidden="true"><i /><i /><i /></span>
          <b aria-hidden="true" style={{ color: theme.name ?? theme.label, "--pm-halo": theme.halo } as CSSProperties}>{calling.callout}</b>
        </button>
      )}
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
