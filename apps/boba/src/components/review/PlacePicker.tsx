"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { track } from "@niche/analytics"
import MapChooser, { type MapChoice } from "@/components/map/MapChooser"
import { detectCurrentPlace, findNearbyPlaces, formatDistance, getCurrentPosition, searchPlacesByName, type FoundPlace, type LatLng } from "@niche/database"

export type PickedPlace = Omit<FoundPlace, "google_place_id" | "distance"> & { google_place_id: string | null }

/**
 * The "where" field: shops near you appear as soon as the screen opens, typing
 * filters them instantly and then searches further afield.
 */
export default function PlacePicker({ id, query, place, onQueryChange, onPick, detect = true }: {
  id: string
  query: string
  place: PickedPlace | null
  onQueryChange: (q: string) => void
  onPick: (p: PickedPlace) => void
  /** Picks where you are by itself. Off when editing: you may be somewhere else by now. */
  detect?: boolean
}) {
  const [here, setHere] = useState<LatLng | null>(null)
  const [nearby, setNearby] = useState<FoundPlace[]>([])
  const [status, setStatus] = useState<"locating" | "ready" | "off">("locating")
  const [remote, setRemote] = useState<FoundPlace[]>([])
  // "You're at <shop>": auto-picked when the person is clearly inside one.
  const [detected, setDetected] = useState<FoundPlace | null>(null)
  const untouched = useRef(true)
  untouched.current = untouched.current && !query && !place

  useEffect(() => {
    const ctrl = new AbortController()
    getCurrentPosition().then(async pos => {
      if (!pos) { setStatus("off"); return }
      setHere(pos)
      const found = await findNearbyPlaces("boba", pos, { limit: 30, signal: ctrl.signal }).catch(() => [])
      if (ctrl.signal.aborted) return
      setNearby(found)
      setStatus("ready")
      // Only if they haven't typed or picked anything while we were looking.
      const here = detectCurrentPlace(found, pos)
      if (here && detect && untouched.current) {
        setDetected(here)
        onPick(here)
        track("cafe_autodetected", { distance: Math.round(here.distance ?? 0) })
      }
    })
    return () => ctrl.abort()
    // Runs once per visit to the screen; onPick is read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const q = query.trim()
  const picked = !!place && place.name === q
  const showDetected = !!detected && picked && place?.google_place_id === detected.google_place_id

  const notHere = () => {
    track("cafe_autodetect_rejected")
    setDetected(null)
    onQueryChange("")
  }

  useEffect(() => {
    if (picked || q.length < 3) { setRemote([]); return }
    const ctrl = new AbortController()
    const t = setTimeout(() => {
      searchPlacesByName(q, here, { signal: ctrl.signal }).then(setRemote).catch(() => {})
    }, 350)
    return () => { clearTimeout(t); ctrl.abort() }
  }, [q, picked, here])

  const suggestions = useMemo(() => {
    if (picked) return []
    if (!q) return nearby.slice(0, 3)
    const needle = q.toLowerCase()
    const local = nearby.filter(p => p.name.toLowerCase().includes(needle)).slice(0, 4)
    const ids = new Set(local.map(p => p.google_place_id))
    return [...local, ...remote.filter(p => !ids.has(p.google_place_id))].slice(0, 6)
  }, [picked, q, nearby, remote])

  // Not listed anywhere? Say so, and offer to add it: pinned where you're
  // standing (so it lands on the map), or just by name.
  const listed = suggestions.some(p => p.name.toLowerCase() === q.toLowerCase())
  const offerNew = !picked && q.length >= 2 && !listed
  // A shop added here (not in any list): how it was placed, for the note under the field.
  const [added, setAdded] = useState<{ place: PickedPlace; how: "here" | "map" | "none" } | null>(null)
  const isNew = picked && !!added && added.place === place
  const addNew = (pin: boolean) => {
    track("cafe_added", { pinned: pin && !!here })
    const p = { name: q, address: "", city: "", state: "", country: "", lat: pin && here ? here.lat : 0, lng: pin && here ? here.lng : 0, google_place_id: null }
    setAdded({ place: p, how: pin && here ? "here" : "none" })
    onPick(p)
  }

  // "Choose on map": for logging after the fact, somewhere you aren't now.
  const [choosing, setChoosing] = useState(false)
  const chooseOnMap = () => { track("cafe_map_opened"); setChoosing(true) }
  const chosen = (c: MapChoice) => {
    setChoosing(false)
    if (c.kind === "place") {
      track("cafe_map_picked")
      const { name, address, city, lat, lng, google_place_id } = c.place
      onPick({ name, address, city, state: "", country: "", lat: Number(lat), lng: Number(lng), google_place_id })
      return
    }
    track("cafe_added", { pinned: true, on_map: true })
    const p = { name: c.name, address: c.address, city: c.city, state: c.state, country: c.country, lat: c.lat, lng: c.lng, google_place_id: null }
    setAdded({ place: p, how: "map" })
    onPick(p)
  }
  const mapLink = (label: string) => (
    <button type="button" onClick={chooseOnMap} style={{ alignSelf: "flex-start", minHeight: 32, padding: 0, background: "none", border: "none", cursor: "pointer", fontSize: 13, color: "var(--c-mid)", textDecoration: "underline", textUnderlineOffset: 3 }}>
      {label}
    </button>
  )

  return (
    <>
      <input id={id} value={query} onChange={e => onQueryChange(e.target.value)}
        placeholder={status === "ready" && nearby.length ? "pick one below, or type a name" : "search a shop"}
        autoComplete="off" role="combobox" aria-expanded={suggestions.length > 0} aria-controls={`${id}-options`}
        className="line-input" style={{ height: 44, fontSize: 17 }} />

      {showDetected && (
        <p className="t-meta" style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
          <svg width="11" height="14" viewBox="0 0 11 14" fill="none" aria-hidden="true">
            <path d="M5.5 13 C5.5 13 1 8.2 1 5.2 A4.5 4.5 0 0 1 10 5.2 C10 8.2 5.5 13 5.5 13 Z" stroke="currentColor" strokeWidth="1.3" />
            <circle cx="5.5" cy="5.2" r="1.5" fill="currentColor" />
          </svg>
          looks like you’re here ·
          <button type="button" onClick={notHere} style={{ minHeight: 32, padding: 0, background: "none", border: "none", color: "inherit", textDecoration: "underline", textUnderlineOffset: 3, cursor: "pointer", fontSize: 13 }}>
            not here?
          </button>
        </p>
      )}

      {isNew && (
        <p className="t-meta" style={{ fontSize: 13 }}>
          new shop · {added?.how === "here" ? "pinned where you are" : added?.how === "map" ? `pinned on the map${place?.address ? ` at ${place.address}` : ""}` : "no location yet"} — it’s added when you save
        </p>
      )}

      {!picked && !q && status === "locating" && (
        <p className="t-meta" style={{ fontSize: 13 }}>finding boba near you…</p>
      )}

      {suggestions.length > 0 && (
        <div>
          {!q && <p className="t-label" style={{ marginBottom: 4 }}>near you</p>}
          <ul id={`${id}-options`} role="listbox" style={{ listStyle: "none" }}>
            {suggestions.map(p => (
              <li key={p.google_place_id} role="presentation">
                <button type="button" role="option" aria-selected={false} onClick={() => onPick(p)} style={{
                  width: "100%", minHeight: 52, padding: "8px 0", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12,
                  textAlign: "left", background: "none", border: "none", borderBottom: "1px solid var(--c-rule)", cursor: "pointer",
                }}>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: "block", fontSize: 15, fontWeight: 600 }}>{p.name}</span>
                    {(p.address || p.city) && (
                      <span className="t-meta" style={{ display: "block", fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {[p.address, p.city].filter(Boolean).join(", ")}
                      </span>
                    )}
                  </span>
                  {p.distance != null && <span className="t-label" style={{ flexShrink: 0 }}>{formatDistance(p.distance)}</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {offerNew && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, paddingTop: 4 }}>
          <p className="t-meta" style={{ fontSize: 13, lineHeight: 1.5 }}>
            {suggestions.length === 0 ? `No shops called “${q}” yet.` : "Not the one you mean?"} Add it — you’ll be the first to log it.
          </p>
          <button type="button" onClick={() => addNew(true)} className="btn btn-secondary" style={{ justifyContent: "flex-start", padding: "0 14px", minHeight: 48 }}>
            ＋ add “{q}”{here ? " · I’m here now" : ""}
          </button>
          {mapLink("I’m not there — choose it on the map")}
          {here && (
            <button type="button" onClick={() => addNew(false)} style={{ alignSelf: "flex-start", minHeight: 32, padding: 0, background: "none", border: "none", cursor: "pointer", fontSize: 13, color: "var(--c-mid)", textDecoration: "underline", textUnderlineOffset: 3 }}>
              add it without a location
            </button>
          )}
        </div>
      )}
      {!picked && !offerNew && mapLink("not here? choose on map")}
      {choosing && <MapChooser name={q} start={here} onChoose={chosen} onClose={() => setChoosing(false)} />}
    </>
  )
}
