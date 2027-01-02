"use client"

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react"
import { areaZoom, introReach, zoomToFit } from "../map/intro"
import PlacesMap, { type Bounds, type MapCamera, type MapPin } from "../map/PlacesMap"
import type { MapTheme } from "../map/theme"
import PlaceClosed from "../place/PlaceClosed"
import WantToTry from "../place/WantToTry"
import "./home.css"
import { pickForYou, pickWords, type Picked, type Taste } from "./pick"
import { isRated, rankPlaces } from "./rank"
import { firstOpen, readHome, readPick, today, writeHome, writePick } from "./state"

interface LatLng { lat: number; lng: number }

/** A place as the map home needs it (a CatalogPlace fits). */
export interface HomePlace {
  id: string
  name: string
  city?: string
  lat: number
  lng: number
  avg_score: number | null
  review_count: number
  distance_m: number
}

/** Somewhere to look: a city, neighbourhood, street or postcode. */
export interface HomeArea extends LatLng { key: string; name: string; detail: string; bounds: Bounds }

/** What someone said about a place. */
export interface Words { text: string; by: string | null }

export interface HomeCopy {
  question: string
  find: string
  search: string
  /** ["café", "cafés"] */
  place: [one: string, many: string]
  /** What its page is called on a button: "shop", "café". */
  shop: string
  /** ["cup", "cups"] */
  log: [one: string, many: string]
  logHere: string
  /** What an unreviewed place looks like on the map: "pearl", "bean". */
  mark: string
}

export interface MapHomeProps<P extends HomePlace, F> {
  storageKey: string
  copy: HomeCopy
  theme: MapTheme
  /** The app's cup, drawn in its own line. */
  cup: ReactNode
  signedIn: boolean
  signInHref: string
  /** Best words per place id, and the places your friends and you have been to or saved. */
  words: Record<string, Words>
  friendPlaceIds: string[]
  savedPlaceIds: string[]
  /** What today's pick goes on. */
  taste: Taste
  /** Big chains stay out of sight until someone logs there or asks for them. */
  isQuiet: (place: P) => boolean
  locate: () => Promise<LatLng | null>
  load: (bounds: Bounds, from: LatLng, signal: AbortSignal) => Promise<{ places: P[]; total: number }>
  /** As they type: our own shops by name, and cities we have shops in. */
  find: (query: string, from: LatLng | null, signal: AbortSignal) => Promise<{ places: P[]; cities: HomeArea[] }>
  /** When they ask to search the map: shops we don't have yet. */
  findNew: (query: string, from: LatLng | null) => Promise<{ key: string; name: string; detail: string; item: F }[]>
  openFound: (item: F) => Promise<void>
  /** When they ask to search the map: areas by name. `sure` is the one to go straight to, if it's clear. Throws if it can't look. */
  findArea: (query: string, from: LatLng | null) => Promise<{ areas: HomeArea[]; sure: HomeArea | null }>
  addHref: (name: string) => string
  logHref: (place: P) => string
  onOpen: (href: string) => void
  /** Puts a place on your "want to try" list, or takes it off. */
  savePlace: (place: P, saved: boolean) => Promise<void>
  /** Places by id, wherever they are: your list, when you ask to see it. */
  loadPlaces: (ids: string[], from: LatLng | null) => Promise<P[]>
  /** Says a place has closed (true), or takes that back (null). Resolves to whether it now counts as closed. */
  sayClosed: (place: P, closed: boolean | null) => Promise<boolean>
  /** Where the map opens for someone who keeps their location to themselves. */
  fallback: LatLng & { name: string }
  /** More ways to browse, under the list. */
  more?: { href: string; label: string }
}

type Filter = "rated" | "friends" | "new" | "saved"
const START_ZOOM = 16.3
const MIN_LOAD_ZOOM = 8
/** The floating menu, and the card above it. */
const MENU_PX = 96
/** The search bar and filters over the top of the map. */
const HEAD_PX = 110
const CARD_PX = 234
/** The welcome card, for its first few seconds. */
const HELLO_PX = 92
/** The line on a picked place's card. */
const PICK_LINE_PX = 30
/** Each way from you: far enough for a pick to be a little trip. */
const PICK_DEG = 0.135

const metres = (m: number) => (m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(m < 9500 ? 1 : 0)} km`)
const score = (n: number) => (n >= 9.95 ? "10" : n.toFixed(1))
const plural = (n: number, [one, many]: [string, string]) => `${n} ${n === 1 ? one : many}`
/** A box reaching `deg` each way: square on the ground, but never wider than `deg` × 1.03, so a first look still counts as a small view that gets filled in. */
const around = (c: LatLng, deg: number): Bounds => {
  const lng = Math.min(deg * 1.03, deg / Math.cos((c.lat * Math.PI) / 180))
  return { west: c.lng - lng, south: c.lat - deg, east: c.lng + lng, north: c.lat + deg }
}

/**
 * Home: the map you open on. It asks where you are, starts on just your dot,
 * and pulls back while the places around you land with their scores and a few
 * of people's words. After that it's yours to explore; the list is one tap away.
 */
export default function MapHome<P extends HomePlace, F>(props: MapHomeProps<P, F>) {
  const { storageKey, copy, theme, cup, signedIn, signInHref, words, isQuiet, fallback, onOpen } = props
  const [phase, setPhase] = useState<"start" | "ask" | "finding" | "opening" | "ready">("start")
  const [here, setHere] = useState<LatLng | null>(null)
  const [located, setLocated] = useState(false)
  const [known, setKnown] = useState<ReadonlyMap<string, P>>(new Map())
  const [nearby, setNearby] = useState<string[]>([])
  const [total, setTotal] = useState<{ shown: number; all: number } | null>(null)
  const [camera, setCamera] = useState<MapCamera | null>(null)
  const [restored, setRestored] = useState<MapCamera | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [view, setView] = useState<"map" | "list">("map")
  const [noMap, setNoMap] = useState(false)
  const [filter, setFilter] = useState<Filter | null>(null)
  const [quietShown, setQuietShown] = useState(false)
  const [query, setQuery] = useState("")
  const [entered, setEntered] = useState(0)
  const [greeting, setGreeting] = useState(false)
  const [gone, setGone] = useState<P | null>(null)
  const [area, setArea] = useState<HomeArea | null>(null)
  const [focus, setFocus] = useState<{ lat: number; lng: number; zoom: number } | null>(null)
  const [loading, setLoading] = useState(false)
  const [problem, setProblem] = useState<"load" | null>(null)
  const [openZoom, setOpenZoom] = useState<{ toZoom: number; ms?: number } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const searchBox = useRef<HTMLInputElement>(null)
  const live = useRef(props)
  live.current = props

  const friends = useMemo(() => new Set(props.friendPlaceIds), [props.friendPlaceIds])
  // Saved or taken off here, on top of what the page came with.
  const [savedHere, setSavedHere] = useState<ReadonlyMap<string, boolean>>(new Map())
  const saved = useMemo(() => {
    const ids = new Set(props.savedPlaceIds)
    for (const [id, on] of savedHere) { if (on) ids.add(id); else ids.delete(id) }
    return ids
  }, [props.savedPlaceIds, savedHere])
  const add = useCallback((places: P[]) => setKnown(prev => {
    const next = new Map(prev)
    for (const p of places) next.set(p.id, p)
    return next
  }), [])

  /** From a point to the opening: what's around it, and how far out to pull back. */
  const begin = useCallback(async (at: LatLng, isYou: boolean) => {
    setHere(at)
    setLocated(isYou)
    setPhase("finding")
    setProblem(null)
    const ctrl = new AbortController()
    let places: P[] = []
    try {
      places = (await live.current.load(around(at, 0.029), at, ctrl.signal)).places
      if (places.length < 6) places = (await live.current.load(around(at, 0.09), at, ctrl.signal)).places
    } catch {
      setProblem("load")
    }
    add(places)
    const size = box.current?.getBoundingClientRect()
    const px = Math.min((size?.width ?? 390) * 0.44, (size?.height ?? 760) * 0.29)
    const loud = places.filter(p => isRated(p) || !live.current.isQuiet(p))
    const reach = introReach(loud.map(p => p.distance_m))
    setNearby(places.filter(p => p.distance_m <= reach * 1.3).map(p => p.id))
    setOpenZoom({ toZoom: zoomToFit(at.lat, reach, px), ms: firstOpen(`${storageKey}:opened`) ? undefined : 2400 })
    setPhase("opening")
  }, [add, storageKey])

  const find = useCallback(async () => {
    setPhase("finding")
    const at = await live.current.locate()
    await begin(at ?? live.current.fallback, !!at)
  }, [begin])

  // Coming back from a shop: the same map. Location already allowed: straight in. Otherwise, ask.
  useEffect(() => {
    const was = readHome<P>(storageKey)
    if (was) {
      setHere(was.here)
      setLocated(was.located)
      add(was.places)
      setNearby(was.places.map(p => p.id))
      setRestored(was.camera)
      setSelectedId(was.selectedId)
      setView(was.view)
      setPhase("ready")
      return
    }
    let gone = false
    const ask = () => { if (!gone) setPhase("ask") }
    if (!navigator.permissions?.query) { ask(); return }
    navigator.permissions.query({ name: "geolocation" }).then(p => {
      if (gone) return
      if (p.state === "granted") void find()
      else ask()
    }, ask)
    return () => { gone = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, [])

  // Load whatever the map settles on.
  const bounds = phase === "ready" && camera && camera.zoom >= MIN_LOAD_ZOOM ? camera.bounds : undefined
  useEffect(() => {
    if (!bounds || !here) return
    const ctrl = new AbortController()
    setLoading(true)
    const t = setTimeout(async () => {
      try {
        const r = await live.current.load(bounds, here, ctrl.signal)
        add(r.places)
        setTotal({ shown: r.places.length, all: r.total })
        setProblem(null)
      } catch {
        if (!ctrl.signal.aborted) setProblem("load")
      } finally {
        if (!ctrl.signal.aborted) setLoading(false)
      }
    }, 250)
    return () => { clearTimeout(t); ctrl.abort() }
  }, [bounds, here, add])

  // Somewhere a little further out to go and look at, once a day. Looked for alongside the map itself, so it calls as soon as the map is up.
  const [pick, setPick] = useState<(Picked<P> & { seen: boolean }) | null>(null)
  useEffect(() => {
    if (!here) return
    const ctrl = new AbortController()
    const day = today()
    const key = `${storageKey}:pick`
    live.current.load(around(here, PICK_DEG), here, ctrl.signal).then(({ places }) => {
      if (ctrl.signal.aborted) return
      const { taste, friendPlaceIds, isQuiet: quietly } = live.current
      const was = readPick(key, day)
      const found = pickForYou(places, { taste, friends: new Set(friendPlaceIds), isQuiet: quietly, day, keep: was?.id })
      if (!found || (was?.seen && found.place.id !== was.id)) return
      add([found.place])
      writePick(key, { day, id: found.place.id, seen: !!was?.seen })
      setPick({ ...found, seen: !!was?.seen })
    }, () => { /* No pick today is fine: the map works without one. */ })
    return () => ctrl.abort()
  }, [here, add, storageKey])
  const pickOpen = !!pick && selectedId === pick.place.id
  const pickOpened = useRef(false)
  useEffect(() => {
    if (!pick || pick.seen) return
    if (pickOpen) {
      pickOpened.current = true
      writePick(`${storageKey}:pick`, { day: today(), id: pick.place.id, seen: true })
    } else if (pickOpened.current) {
      // It keeps calling while its card is up, so you see it when you arrive. Closing the card ends it for the day.
      setPick({ ...pick, seen: true })
    }
  }, [pick, pickOpen, storageKey])
  const callingId = pick && !pick.seen && !filter && (phase === "opening" || phase === "ready") ? pick.place.id : null

  const everyone = useMemo(() => [...known.values()], [known])
  const quiet = useCallback((p: P) => !isRated(p) && !saved.has(p.id) && isQuiet(p), [isQuiet, saved])
  const shown = useMemo(() => everyone.filter(p => {
    if (p.id === selectedId) return true
    if (quiet(p) && !quietShown) return false
    if (filter === "rated") return isRated(p)
    if (filter === "friends") return friends.has(p.id)
    if (filter === "new") return !isRated(p)
    if (filter === "saved") return saved.has(p.id)
    return true
  }), [everyone, quiet, quietShown, filter, friends, saved, selectedId])
  const pins = useMemo<MapPin[]>(() => shown.map(p => ({
    id: p.id, name: p.name, city: p.city, lat: p.lat, lng: p.lng, href: `/place/${p.id}`,
    score: isRated(p) ? p.avg_score : null, quiet: quiet(p), callout: pick && p.id === callingId ? pickWords(pick.reason).tag : undefined,
    quote: words[p.id] ? `“${words[p.id]!.text}”` : located ? `${metres(p.distance_m)} away` : undefined,
  })), [shown, quiet, words, located, pick, callingId])
  const selected = selectedId ? known.get(selectedId) ?? null : null

  // Remember the map for the way back.
  useEffect(() => {
    if (phase !== "ready" || !here) return
    writeHome<P>(storageKey, { here, located, places: everyone.slice(0, 300), camera: camera ?? restored, selectedId, view })
  }, [phase, here, located, everyone, camera, restored, selectedId, view, storageKey])

  const arrived = useCallback(() => {
    setOpenZoom(null)
    setPhase("ready")
    setGreeting(true)
  }, [])
  useEffect(() => {
    if (!greeting) return
    const t = setTimeout(() => setGreeting(false), 7000)
    return () => clearTimeout(t)
  }, [greeting])
  const unavailable = useCallback(() => { setNoMap(true); setView("list"); setPhase("ready") }, [])
  const select = useCallback((id: string | null) => { setGreeting(false); setGone(null); setSelectedId(id) }, [])
  const save = async (p: P, on: boolean) => {
    await props.savePlace(p, on)
    setSavedHere(prev => new Map(prev).set(p.id, on))
  }
  // Your list can be anywhere, not just where the map has been.
  const showList = async () => {
    const missing = [...saved].filter(id => !known.has(id))
    if (missing.length > 0) add(await props.loadPlaces(missing, here).catch(() => []))
  }
  const closeFor = (p: P) => {
    setKnown(prev => new Map([...prev].filter(([id]) => id !== p.id)))
    setSelectedId(null)
    setGone(p)
  }
  const bringBack = async (p: P) => {
    if (await props.sayClosed(p, null).catch(() => true)) return
    add([p])
    select(p.id)
  }

  const goToArea = async (a: HomeArea) => {
    searchBox.current?.blur()
    setQuery("")
    setFilter(null)
    setSelectedId(null)
    setGreeting(false)
    setArea(a)
    if (!noMap) {
      const size = box.current?.getBoundingClientRect()
      setFocus({ lat: a.lat, lng: a.lng, zoom: areaZoom(a.bounds, { width: size?.width ?? 390, height: size?.height ?? 760 }) })
      setView("map")
      return
    }
    setLoading(true)
    try {
      const { places } = await live.current.load(around(a, 0.028), here ?? a, new AbortController().signal)
      add(places)
      setNearby(places.map(p => p.id))
      setProblem(null)
    } catch {
      setProblem("load")
    } finally {
      setLoading(false)
    }
  }

  const near = nearby.map(id => known.get(id)).filter((p): p is P => !!p)
  const loudNear = near.filter(p => !quiet(p))
  const quietNear = near.length - loudNear.length
  const inSight = (p: P) => (camera ? inView(p, camera) : nearby.includes(p.id))
  const empty = !everyone.some(p => inSight(p) && !quiet(p))
  // Still looking at the area they searched for.
  const areaShown = area && (!camera || inView(area, camera)) ? area : null
  const ratedNear = near.filter(isRated).length
  const anyQuiet = everyone.some(quiet)
  const typed = query.trim()
  const settled = phase === "ready"
  const onMap = view === "map" && !typed
  const goTo = (p: P) => { add([p]); setQuery(""); setFilter(null); setView(noMap ? "list" : "map"); if (noMap) onOpen(`/place/${p.id}`); else select(p.id) }

  return (
    <div className="mh" ref={box} style={{ "--mh-land": theme.background } as CSSProperties}>
      {here && !noMap && phase !== "finding" && (
        <PlacesMap
          key={`${here.lat},${here.lng}`}
          center={here} pins={pins} theme={theme} label={`Map of ${copy.place[1]} near you`} noun={copy.place}
          height="100%" bare showMe={located} zoom={START_ZOOM} camera={restored} labelZoom={11}
          coveredAbove={HEAD_PX} coveredBelow={selected ? CARD_PX + MENU_PX + (pickOpen ? PICK_LINE_PX : 0) : greeting ? HELLO_PX + MENU_PX : MENU_PX} focus={focus}
          intro={openZoom} onIntroEnd={arrived} onUnavailable={unavailable}
          onCameraChange={setCamera} selectedId={selectedId} onSelect={select}
        />
      )}

      {(phase === "start" || phase === "ask" || phase === "finding") && (
        <div className="mh-blank"><span className="mh-dot" aria-hidden="true" /></div>
      )}
      {phase === "ask" && (
        <section className="mh-sheet">
          <span className="mh-cup">{cup}</span>
          <h1 className="t-display">{copy.question}</h1>
          <button type="button" className="btn btn-primary" onClick={() => void find()}>{copy.find}</button>
          <button type="button" className="mh-quietlink" onClick={() => void begin(fallback, false)}>look around {fallback.name} instead</button>
        </section>
      )}
      {phase === "finding" && <p className="mh-status" role="status">finding {copy.place[1]} around {located || !here ? "you" : fallback.name}…</p>}
      {phase === "opening" && <button type="button" className="mh-skip" onClick={() => setOpenZoom(null)}>skip</button>}

      {settled && (
        <div className={onMap ? "mh-bar" : "mh-bar mh-solid"}>
          <div className="mh-row">
            <input ref={searchBox} type="search" className="mh-search" onKeyDown={e => { if (e.key === "Enter") setEntered(n => n + 1) }} aria-label={copy.search} placeholder={copy.search} autoComplete="off" enterKeyHint="search"
              value={query} onChange={e => { setQuery(e.target.value); setGreeting(false) }} />
            {!noMap && (
              <span className="mh-seg" role="group" aria-label="View">
                {(["map", "list"] as const).map(v => <button key={v} type="button" aria-pressed={view === v} onClick={() => { setView(v); setQuery("") }}>{v}</button>)}
              </span>
            )}
          </div>
          {!typed && (
            <div className="mh-chips">
              {([["rated", "rated", true], ["friends", "friends went", signedIn], ["new", "not rated yet", true], ["saved", "want to try", signedIn]] as const)
                .filter(([, , ok]) => ok)
                .map(([key, label]) => <button key={key} type="button" aria-pressed={filter === key} onClick={() => { setFilter(f => (f === key ? null : key)); select(null); if (key === "saved" && filter !== key) void showList() }}>{label}</button>)}
              {anyQuiet && <button type="button" className="mh-dashed" aria-pressed={quietShown} onClick={() => { setQuietShown(q => !q); setGreeting(false) }}>big chains</button>}
            </div>
          )}
        </div>
      )}

      {settled && typed && (
        <Results key="results" query={typed} here={here} local={everyone} copy={copy} signedIn={signedIn} find={props.find} openFound={props.openFound}
          findArea={props.findArea} findNew={props.findNew} entered={entered} onArea={a => void goToArea(a)} near={camera ?? here} addHref={props.addHref} onPick={goTo} onOpen={onOpen} />
      )}
      {settled && !typed && view === "list" && (
        <PlaceList places={shown.filter(inSight)} copy={copy} words={words} located={located}
          isQuiet={isQuiet} title={areaShown ? `good in ${areaShown.name}` : located && here && (!camera || inView(here, camera)) ? "good near you" : "good around here"}
          loading={loading} hiddenQuiet={quietShown || filter ? 0 : everyone.filter(p => quiet(p) && inSight(p)).length} showQuiet={() => setQuietShown(true)} onOpen={onOpen} more={signedIn ? props.more : undefined} />
      )}

      {settled && onMap && (
        <div className="mh-foot">
          {problem && <p className="mh-note" role="status">Couldn’t load {copy.place[1]} just now. Move the map to try again.</p>}
          {!problem && !selected && !greeting && empty && !filter && (loading || total) && <p className="mh-note" role="status">{loading ? `Finding ${copy.place[1]}${areaShown ? ` in ${areaShown.name}` : ""}…` : `No ${copy.place[1]} here yet. Try zooming out.`}</p>}
          {!problem && !selected && !greeting && !empty && total && total.all > total.shown && <p className="mh-note">Showing {total.shown} of {total.all}. Zoom in for the rest.</p>}
          {filter === "saved" && !selected && !shown.some(inSight) && <p className="mh-note" role="status">{saved.size === 0 ? `Nothing on your list yet. Open any ${copy.shop} to add it.` : "Nothing from your list in view. Try zooming out."}</p>}
          {gone && !selected && <p className="mh-note" role="status">{gone.name} is off the map. Thanks! <button type="button" className="mh-undo" onClick={() => void bringBack(gone)}>undo</button></p>}
          {selected ? (
            <article className="mh-card" aria-label={selected.name}>
              <button type="button" className="mh-head" onClick={() => onOpen(signedIn ? `/place/${selected.id}` : signInHref)}>
                <span className="mh-cup">{cup}</span>
                <span className="mh-what">
                  <b>{selected.name}</b>
                  <span>{[located ? `${metres(selected.distance_m)} away` : selected.city, isRated(selected) ? plural(selected.review_count, copy.log) : "not rated yet"].filter(Boolean).join(" · ")}</span>
                </span>
                {isRated(selected) && <span className="t-score mh-big">{score(selected.avg_score!)}</span>}
              </button>
              {pick && pickOpen && <p className="mh-picked"><b>{pickWords(pick.reason).tag}</b> {pickWords(pick.reason).line}</p>}
              <p className="t-hand mh-words">{words[selected.id] ? `“${clip(words[selected.id]!.text)}”` : isRated(selected) ? (signedIn ? "" : "sign in to read what people said") : "nobody has rated it yet. go first?"}</p>
              <div className="mh-two">
                {signedIn
                  ? <><button type="button" className="btn btn-secondary btn-sm" onClick={() => onOpen(`/place/${selected.id}`)}>see the {copy.shop}</button>
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => onOpen(props.logHref(selected))}>{copy.logHere}</button></>
                  : <button type="button" className="btn btn-primary btn-sm" onClick={() => onOpen(signInHref)}>sign in to see more</button>}
              </div>
              {signedIn && (
                <div className="mh-more" key={selected.id}>
                  <WantToTry small saved={saved.has(selected.id)} onSave={on => save(selected, on)} />
                  <PlaceClosed name={selected.name} closed={false} said={null} onSay={c => props.sayClosed(selected, c)} onClosed={() => closeFor(selected)} />
                </div>
              )}
            </article>
          ) : greeting && (
            <div className="mh-card mh-hello" role="status">
              <span className="mh-cup">{cup}</span>
              <span className="mh-what">
                <b>{plural(loudNear.length, copy.place)} {located ? "near you" : `around ${fallback.name}`}</b>
                <span>
                  {quietNear > 0 && `${plural(quietNear, ["big chain", "big chains"])} tucked away. `}
                  {ratedNear > 0 ? `${ratedNear} rated so far. ` : loudNear.length > 0 ? "None rated yet. " : ""}
                  {loudNear.length > 0 ? `Tap any ${copy.mark}.` : "Zoom out to find some."}
                </span>
              </span>
              {!signedIn && <button type="button" className="btn btn-primary btn-sm" onClick={() => onOpen(signInHref)}>join</button>}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

const clip = (text: string) => (text.length > 80 ? `${text.slice(0, 78).trim()}…` : text)
const inView = (p: LatLng, { bounds: b }: MapCamera) => !b || (p.lat >= b.south && p.lat <= b.north && p.lng >= b.west && p.lng <= b.east)

function PinIcon() {
  return (
    <svg className="mh-pin" width="22" height="26" viewBox="0 0 20 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M10 22 C10 22 2.5 14.5 2.5 9 A7.5 7.5 0 0 1 17.5 9 C17.5 14.5 10 22 10 22 Z" strokeLinejoin="round" />
      <circle cx="10" cy="9" r="2.6" />
    </svg>
  )
}

function Row({ place, copy, located, words, onOpen }: { place: HomePlace; copy: HomeCopy; located: boolean; words?: Words; onOpen: () => void }) {
  return (
    <li>
      <button type="button" className="mh-li" onClick={onOpen}>
        <span className="mh-what">
          <b>{place.name}</b>
          <span>{[located ? metres(place.distance_m) : place.city, isRated(place) ? plural(place.review_count, copy.log) : "not rated yet"].filter(Boolean).join(" · ")}</span>
          {words && <span className="t-hand mh-said">“{clip(words.text)}”</span>}
        </span>
        {isRated(place) && <span className="t-score">{score(place.avg_score!)}</span>}
      </button>
    </li>
  )
}

function PlaceList<P extends HomePlace>({ places, copy, words, located, isQuiet, title, loading, hiddenQuiet, showQuiet, onOpen, more }: {
  places: P[]; copy: HomeCopy; words: Record<string, Words>; located: boolean; isQuiet: (p: P) => boolean
  title: string; loading: boolean; hiddenQuiet: number; showQuiet: () => void; onOpen: (href: string) => void; more?: { href: string; label: string }
}) {
  const ranked = rankPlaces(places, isQuiet).slice(0, 60)
  return (
    <section className="mh-page" aria-label={copy.place[1]}>
      <h1 className="t-display">{title},<br />right now</h1>
      {ranked.length === 0 && <p className="t-meta">{loading ? `Finding ${copy.place[1]}…` : "Nothing here matches yet."}</p>}
      <ul>{ranked.map(p => <Row key={p.id} place={p} copy={copy} located={located} words={words[p.id]} onOpen={() => onOpen(`/place/${p.id}`)} />)}</ul>
      {hiddenQuiet > 0 && <button type="button" className="mh-quietlink" onClick={showQuiet}>{plural(hiddenQuiet, ["big chain", "big chains"])} tucked away, show {hiddenQuiet === 1 ? "it" : "them"}</button>}
      {more && <button type="button" className="mh-quietlink" onClick={() => onOpen(more.href)}>{more.label}</button>}
    </section>
  )
}

function Results<P extends HomePlace, F>({ query, here, near, entered, findArea, findNew, onArea, local, copy, signedIn, find, openFound, addHref, onPick, onOpen }: {
  query: string; here: LatLng | null; local: P[]; copy: HomeCopy; signedIn: boolean
  /** Goes up each time they press enter. */
  entered: number
  /** Where the map is looking: areas close to it come first. */
  near: LatLng | null; findArea: MapHomeProps<P, F>["findArea"]; findNew: MapHomeProps<P, F>["findNew"]; onArea: (a: HomeArea) => void
  find: MapHomeProps<P, F>["find"]; openFound: MapHomeProps<P, F>["openFound"]
  addHref: (name: string) => string; onPick: (p: P) => void; onOpen: (href: string) => void
}) {
  const [remote, setRemote] = useState<Awaited<ReturnType<typeof find>>>({ places: [], cities: [] })
  const [opening, setOpening] = useState<string | null>(null)
  const [searched, setSearched] = useState<{ query: string; state: "looking" | "failed" | "done"; areas: HomeArea[]; fresh: Awaited<ReturnType<typeof findNew>> } | null>(null)
  const look = searched?.query === query ? searched : null
  // What's typed now, for answers that arrive after they've typed on.
  const typing = useRef(query)
  useEffect(() => {
    typing.current = query
    return () => { typing.current = "" }
  }, [query])
  const searchMap = async () => {
    if (look?.state === "looking") return
    const current = () => typing.current === query
    setSearched({ query, state: "looking", areas: [], fresh: [] })
    try {
      const { areas, sure } = await findArea(query, near)
      if (!current()) return
      // "gong cha" might also be a street somewhere: only leave the shops for a place called just that.
      if (sure && (!shopNamed || q.startsWith(sure.name.toLowerCase()))) { onArea(sure); return }
      setSearched({ query, state: signedIn ? "looking" : "done", areas, fresh: [] })
      if (!signedIn) return
      const fresh = await findNew(query, near).catch(() => [])
      if (current()) setSearched({ query, state: "done", areas, fresh })
    } catch {
      if (current()) setSearched({ query, state: "failed", areas: [], fresh: [] })
    }
  }
  const findRef = useRef(find)
  findRef.current = find
  useEffect(() => {
    if (query.length < 2) return
    const ctrl = new AbortController()
    const t = setTimeout(() => {
      findRef.current(query, here, ctrl.signal).then(r => { if (!ctrl.signal.aborted) setRemote(r) }, () => {})
    }, 300)
    return () => { clearTimeout(t); ctrl.abort() }
  }, [query, here])

  const q = query.toLowerCase()
  const hits = new Map(local.filter(p => p.name.toLowerCase().includes(q)).map(p => [p.id, p]))
  for (const p of remote.places) if (!hits.has(p.id) && p.name.toLowerCase().includes(q)) hits.set(p.id, p)
  const ranked = rankPlaces([...hits.values()], () => false).slice(0, 25)
  const shopNamed = ranked.some(p => p.name.toLowerCase().startsWith(q))
  const cities = remote.cities.filter(c => c.name.toLowerCase().startsWith(q.split(",")[0]!.trim()))
  const areas = [...cities, ...(look?.areas ?? [])]
  const nothing = look?.state === "done" && look.areas.length === 0 && look.fresh.length === 0
  const pressed = useRef(entered)
  useEffect(() => {
    if (pressed.current === entered) return
    pressed.current = entered
    if (query.length >= 2) void searchMap()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on a key press
  }, [entered])
  const mapped = (p: P) => p.lat !== 0 || p.lng !== 0
  return (
    <section className="mh-page mh-results" aria-label="Search results">
      {areas.length > 0 && (
        <ul aria-label="Areas">{areas.map(a => (
          <li key={a.key}><button type="button" className="mh-li" onClick={() => onArea(a)}><PinIcon /><span className="mh-what"><b>{a.name}</b><span>{a.detail}</span></span></button></li>
        ))}</ul>
      )}
      {query.length >= 2 && !(look?.state === "done" && !nothing) && (
        <button type="button" className="mh-li" disabled={look?.state === "looking"} onClick={() => void searchMap()}>
          <PinIcon />
          <span className="mh-what">
            <b>search the map for “{clip(query)}”</b>
            <span role="status">{look?.state === "looking" ? "looking…" : look?.state === "failed" ? "Couldn’t look that up just now. Tap to try again." : nothing ? "Nothing on the map by that name." : `a city, a street, or a ${copy.shop} we don’t have yet`}</span>
          </span>
        </button>
      )}
      <ul>{ranked.map(p => <Row key={p.id} place={p} copy={copy} located={!!here && mapped(p)} onOpen={() => (mapped(p) ? onPick(p) : onOpen(`/place/${p.id}`))} />)}</ul>
      {signedIn && !!look?.fresh.length && <p className="t-label mh-gap">on the map, not here yet</p>}
      {signedIn && <ul>{look?.fresh.map(f => (
        <li key={f.key}>
          <button type="button" className="mh-li" disabled={opening === f.key} onClick={() => { setOpening(f.key); void openFound(f.item).finally(() => setOpening(null)) }}>
            <span className="mh-what"><b>{f.name}</b><span>{opening === f.key ? "opening…" : f.detail}</span></span>
          </button>
        </li>
      ))}</ul>}
      {signedIn && query.length >= 2 && (
        <button type="button" className="btn btn-secondary mh-gap" onClick={() => onOpen(addHref(query))}>＋ add “{clip(query)}” and log a {copy.log[0]}</button>
      )}
    </section>
  )
}
