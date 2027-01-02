"use client"

import dynamic from "next/dynamic"
import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { firstProgress, formatDistance, type CatalogPlace, type LatLng } from "@niche/database"
import type { MapCamera } from "@/components/map/CafeMap"
import { useViewPlaces } from "@/components/map/useViewPlaces"
import FirstBadgeRow from "@/components/badges/FirstBadgeRow"
import { SectionHeading } from "@/components/ui/Primitives"
import { formatScore } from "@/lib/boba"
import { readNearState, writeNearState } from "./nearState"

// MapLibre is ~200 kB; only load it when someone switches to the map.
const CafeMap = dynamic(() => import("@/components/map/CafeMap"), {
  ssr: false,
  loading: () => <div style={{ height: 420, background: "var(--c-tint)", borderRadius: 18 }} />,
})

const KIND_LABEL: Record<string, string> = { specialty: "specialty", chain: "chain", casual: "shop" }

export type NearStatus = "locating" | "loading" | "ready" | "no-location" | "error"

const isReviewed = (p: CatalogPlace) => p.review_count > 0 && p.avg_score != null
const metaLine = (p: CatalogPlace) => [p.kind ? KIND_LABEL[p.kind] : null, ...p.descriptors.slice(0, 2)].filter(Boolean).join(" · ")

/**
 * Every boba shop around you — reviewed or not — as a list or a map, plus a
 * "be the first" tab of the ones nobody has logged yet.
 */
export default function NearYou({ here, status, places, firsts }: {
  here: LatLng | null
  status: NearStatus
  places: CatalogPlace[]
  firsts: number
}) {
  const [tab, setTab] = useState<"near" | "first">("near")
  const [view, setView] = useState<"list" | "map">("list")
  const [expanded, setExpanded] = useState(false)
  const [camera, setCamera] = useState<MapCamera | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [restored, setRestored] = useState(false)

  // Come back to the same tab, view, pin and map position after opening a shop.
  useEffect(() => {
    const saved = readNearState()
    if (saved) {
      setTab(saved.tab)
      setView(saved.view)
      setCamera(saved.camera)
      setSelectedId(saved.selectedId)
    }
    // Links from badges (/explore?tab=first) open straight on "be the first".
    if (new URLSearchParams(window.location.search).get("tab") === "first") setTab("first")
    setRestored(true)
  }, [])
  useEffect(() => {
    if (restored) writeNearState({ tab, view, selectedId })
  }, [restored, tab, view, selectedId])

  const unreviewed = useMemo(() => places.filter(p => !isReviewed(p)), [places])
  const list = tab === "first" ? unreviewed : places
  // Independents first, chains after (each group still nearest first): a
  // dozen chains shouldn't bury the one local shop.
  const ordered = useMemo(() => [...list.filter(p => p.kind !== "chain"), ...list.filter(p => p.kind === "chain")], [list])
  const shown = expanded ? ordered : ordered.slice(0, 10)

  // The map shows what's on screen as you pan and zoom, as well as what's around you.
  const onScreen = useViewPlaces(view === "map" ? camera : null, here)
  const mapPlaces = useMemo(() => {
    const byId = new Map(places.map(p => [p.id, p]))
    for (const p of onScreen.places) byId.set(p.id, p)
    const all = [...byId.values()]
    return tab === "first" ? all.filter(p => !isReviewed(p)) : all
  }, [places, onScreen.places, tab])
  const pins = useMemo(() => mapPlaces.map(p => ({
    id: p.id, name: p.name, lat: p.lat, lng: p.lng, score: isReviewed(p) ? p.avg_score : null, href: `/place/${p.id}`,
  })), [mapPlaces])
  const selected = mapPlaces.find(p => p.id === selectedId) ?? null
  const progress = firstProgress(firsts)

  const onCamera = (c: MapCamera) => {
    setCamera(c)
    writeNearState({ camera: c })
  }
  const hidden = onScreen.total - onScreen.places.length

  return (
    <section aria-labelledby="near-you">
      <SectionHeading aside={places.length > 0 ? (
        <span role="group" aria-label="View" style={{ display: "flex", gap: 6 }}>
          <button type="button" className="pill" aria-pressed={view === "list"} onClick={() => setView("list")}>list</button>
          <button type="button" className="pill" aria-pressed={view === "map"} onClick={() => setView("map")}>map</button>
        </span>
      ) : undefined}>
        <span id="near-you">near you</span>
      </SectionHeading>

      <div role="tablist" aria-label="Which shops" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", margin: "0 24px 14px" }}>
        {([["near", "everything"], ["first", "be the first"]] as const).map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key}
            onClick={() => { setTab(key); setSelectedId(null); setExpanded(false) }}
            style={{
              height: 44, background: "none", border: "none", cursor: "pointer", fontSize: 14,
              fontWeight: tab === key ? 500 : 400, color: tab === key ? "var(--c-ink)" : "var(--c-mid)",
              borderBottom: tab === key ? "1.5px solid var(--c-ink)" : "1px solid var(--c-rule)",
            }}>
            {label}{key === "first" && status === "ready" ? ` · ${unreviewed.length}` : ""}
          </button>
        ))}
      </div>

      {tab === "first" && (
        <div style={{ margin: "0 24px 16px", padding: "16px 18px", border: "1px dashed var(--c-rule)", borderRadius: 18, display: "flex", flexDirection: "column", gap: 10 }}>
          <span className="t-title" style={{ fontSize: 20, lineHeight: 1.2 }}>
            {progress.count === 0 ? "Be the first to log a boba somewhere" : `You were first at ${progress.count} ${progress.count === 1 ? "shop" : "shops"}`}
          </span>
          <span className="t-meta" style={{ fontSize: 13, lineHeight: 1.5 }}>
            {progress.next
              ? `${progress.toNext} more ${progress.toNext === 1 ? "first" : "firsts"} for the ${progress.next.name} badge. The shop page will say you found it.`
              : "Every first-reviewer badge collected. Legendary."}
          </span>
          <FirstBadgeRow count={progress.count} />
        </div>
      )}

      {(status === "locating" || status === "loading") && (
        <p className="t-meta" style={{ padding: "0 24px" }}>{status === "locating" ? "finding where you are…" : "finding boba around you…"}</p>
      )}
      {status === "no-location" && (
        <p className="t-meta" style={{ padding: "0 24px", lineHeight: 1.5 }}>Turn on location to see every boba shop around you, including ones nobody has logged yet.</p>
      )}
      {status === "error" && <p className="t-meta" style={{ padding: "0 24px" }}>Couldn’t load shops near you — try again in a bit.</p>}
      {status === "ready" && list.length === 0 && (
        <p className="t-meta" style={{ padding: "0 24px" }}>
          {tab === "first" ? "Every shop around here has been logged. Try the map further out." : "No boba shops found around here yet."}
        </p>
      )}

      {status === "ready" && list.length > 0 && view === "map" && here && restored && (
        <div style={{ margin: "0 12px" }}>
          <div style={{ position: "relative" }}>
            <CafeMap center={here} pins={pins} camera={camera} onCameraChange={onCamera} selectedId={selectedId} onSelect={setSelectedId} height={460} />
            {selected && <PreviewCard place={selected} onClose={() => setSelectedId(null)} />}
          </div>
          <p className="t-meta" style={{ fontSize: 11, padding: "6px 12px 0" }}>
            {selected ? "" : hidden > 0 ? `Showing ${onScreen.places.length} of ${onScreen.total} shops here. Zoom in to see them all.` : "Tap a pin for a preview."}
          </p>
        </div>
      )}

      {status === "ready" && list.length > 0 && view === "list" && (
        <ul style={{ listStyle: "none", padding: "0 24px" }}>
          {shown.map(p => {
            const reviewed = isReviewed(p)
            const meta = metaLine(p)
            return (
              <li key={p.id}>
                <Link href={`/place/${p.id}`} style={{ display: "grid", gridTemplateColumns: "52px 1fr auto", gap: 14, alignItems: "center", padding: "12px 0", borderBottom: "1px solid var(--c-rule)" }}>
                  <span aria-hidden="true" className={reviewed ? "t-score" : "t-display"} style={{
                    height: 52, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 18,
                    fontSize: reviewed ? 22 : 26, fontStyle: reviewed ? undefined : "italic",
                    color: reviewed ? "var(--c-jade)" : "var(--c-mid)",
                    background: reviewed ? "var(--c-paper)" : "var(--c-tint)", border: reviewed ? "1px solid var(--c-rule)" : "none",
                  }}>
                    {reviewed ? formatScore(p.avg_score) : p.name.trim()[0]?.toLowerCase()}
                  </span>
                  <span style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
                    <span className="t-title" style={{ fontSize: 19, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.name}</span>
                    {meta && <span className="t-meta" style={{ fontSize: 12 }}>{meta}</span>}
                    <span style={{ fontSize: 12, color: reviewed ? "var(--c-mid)" : "var(--c-ink)" }}>
                      {reviewed ? `${p.review_count} ${p.review_count === 1 ? "sip" : "sips"} logged` : "no sips yet · be the first"}
                    </span>
                  </span>
                  <span className="t-label" style={{ flexShrink: 0 }}>{formatDistance(p.distance_m)}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
      {status === "ready" && view === "list" && list.length > 10 && !expanded && (
        <button type="button" className="t-label" onClick={() => setExpanded(true)}
          style={{ display: "block", margin: "8px auto 0", minHeight: 44, background: "none", border: "none", cursor: "pointer" }}>
          show all {list.length}
        </button>
      )}
    </section>
  )
}

/** The shop you tapped on the map: name, what it is, its score or "be the first". */
function PreviewCard({ place, onClose }: { place: CatalogPlace; onClose: () => void }) {
  const reviewed = isReviewed(place)
  const meta = [metaLine(place), formatDistance(place.distance_m)].filter(Boolean).join(" · ")
  return (
    <div style={{ position: "absolute", left: 10, right: 10, bottom: 10, zIndex: 3, background: "var(--c-paper)", border: "1px solid var(--c-rule)", borderRadius: 18, boxShadow: "0 6px 18px rgba(28,20,16,.16)", display: "flex", alignItems: "stretch" }}>
      <Link href={`/place/${place.id}`} style={{ flexGrow: 1, minWidth: 0, display: "grid", gridTemplateColumns: "48px 1fr", gap: 12, alignItems: "center", padding: "12px 4px 12px 12px" }}>
        <span aria-hidden="true" className={reviewed ? "t-score" : "t-display"} style={{
          height: 48, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 18,
          fontSize: reviewed ? 20 : 24, fontStyle: reviewed ? undefined : "italic",
          color: reviewed ? "var(--c-jade)" : "var(--c-mid)", background: reviewed ? "var(--c-paper)" : "var(--c-tint)",
          border: reviewed ? "1px solid var(--c-rule)" : "none",
        }}>
          {reviewed ? formatScore(place.avg_score) : place.name.trim()[0]?.toLowerCase()}
        </span>
        <span style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
          <span className="t-title" style={{ fontSize: 19, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{place.name}</span>
          {meta && <span className="t-meta" style={{ fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{meta}</span>}
          <span style={{ fontSize: 12, color: "var(--c-ink)" }}>
            {reviewed ? `${place.review_count} ${place.review_count === 1 ? "sip" : "sips"} logged · open →` : "no sips yet · be the first →"}
          </span>
        </span>
      </Link>
      <button type="button" aria-label="Close preview" onClick={onClose}
        style={{ width: 44, flexShrink: 0, background: "none", border: "none", cursor: "pointer", fontSize: 18, color: "var(--c-mid)" }}>×</button>
    </div>
  )
}
