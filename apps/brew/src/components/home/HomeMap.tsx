"use client"

import { useRouter } from "next/navigation"
import { createClient } from "@niche/auth/client"
import {
  isBigCoffeeChain, distanceMetres, findAreas, findKnownCities, formatDistance, getCurrentPosition, getPlacesByIds, importFoundPlace, obviousArea, searchPlaces, sayPlaceClosed, searchPlacesByName, setPlaceSaved, typedCity,
  type CatalogPlace, type FoundPlace, type HomeMarks, type LatLng,
} from "@niche/database"
import type { Place } from "@niche/shared-types"
import { MapHome, type HomeCopy } from "@niche/ui/home"
import type { Bounds } from "@niche/ui/map"
import { useMapTheme } from "@/components/map/theme"
import { SteamingCup } from "@/components/ui/Doodles"
import { APP_ID, isHomePlace } from "@/lib/brew"

const COPY: HomeCopy = {
  question: "where’s the good coffee?",
  find: "find coffee near me",
  search: "search cafés or a city",
  place: ["café", "cafés"],
  shop: "café",
  log: ["cup", "cups"],
  logHere: "log a cup here",
  mark: "bean",
}

/** Where the map opens for someone who doesn't share their location. */
const FALLBACK = { lat: 33.6866, lng: -117.834, name: "Irvine" }

const isQuiet = (p: CatalogPlace) => isBigCoffeeChain(p.name)

async function load(bounds: Bounds, from: LatLng, signal: AbortSignal) {
  const params = new URLSearchParams({
    bounds: [bounds.west, bounds.south, bounds.east, bounds.north].map(n => n.toFixed(5)).join(","),
    from: `${from.lat.toFixed(5)},${from.lng.toFixed(5)}`,
  })
  const res = await fetch(`/api/places/bbox?${params}`, { signal })
  if (!res.ok) throw new Error(String(res.status))
  const body: { places: CatalogPlace[]; total: number } = await res.json()
  return body
}

/** A place from the database, as the map shows it. */
function onMap(p: Place, from: LatLng | null): CatalogPlace {
  const at = { lat: Number(p.lat), lng: Number(p.lng) }
  return {
    id: p.id, name: p.name, address: p.address ?? "", city: p.city ?? "", ...at,
    google_place_id: p.google_place_id ?? null, cover_image_url: p.cover_image_url ?? null,
    avg_score: p.avg_score == null ? null : Number(p.avg_score), review_count: Number(p.review_count ?? 0),
    kind: null, descriptors: [], distance_m: from ? distanceMetres(from, at) : 0,
  }
}

async function find(query: string, from: LatLng | null) {
  const supabase = createClient()
  const [ours, cities] = await Promise.all([
    searchPlaces(supabase, { app_id: APP_ID, query }).catch(() => []),
    findKnownCities(supabase, { app_id: APP_ID, query, noun: COPY.place }).catch(() => []),
  ])
  return { places: ours.filter(p => !p.closed && !isHomePlace(p)).map(p => onMap(p, from)), cities }
}

/** Shops on OpenStreetMap that we don't have yet. */
async function findNew(query: string, from: LatLng | null) {
  const [listed, ours] = await Promise.all([searchPlacesByName(query, from), searchPlaces(createClient(), { app_id: APP_ID, query }).catch(() => [])])
  const ids = new Set(ours.map(p => p.google_place_id).filter(Boolean))
  return listed.filter(p => !ids.has(p.google_place_id)).map(item => ({
    key: item.google_place_id, name: item.name, item,
    detail: [item.address || item.city, formatDistance(item.distance)].filter(Boolean).join(" · ") || "no cups yet",
  }))
}

/** A city we have shops in, if that's what they typed; otherwise anywhere on the map. */
async function findArea(query: string, from: LatLng | null) {
  const known = typedCity(await findKnownCities(createClient(), { app_id: APP_ID, query, noun: COPY.place }).catch(() => []), query)
  if (known) return { areas: [known], sure: known }
  const areas = await findAreas(query, from)
  return { areas, sure: obviousArea(areas, from) }
}

/** brew's home: the map (see @niche/ui/home), with brew's words, colours and data. */
export default function HomeMap({ userId, marks }: { userId: string | null; marks: HomeMarks }) {
  const router = useRouter()
  const theme = useMapTheme()
  const openFound = async (place: FoundPlace) => {
    const id = await importFoundPlace(createClient(), { app_id: APP_ID, place }).catch(() => null)
    if (id) router.push(`/place/${id}`)
  }
  return (
    <MapHome<CatalogPlace, FoundPlace>
      storageKey="brew:home" copy={COPY} theme={theme} cup={<SteamingCup size={56} />}
      signedIn={!!userId} signInHref="/auth/login"
      words={marks.words} friendPlaceIds={marks.friendPlaceIds} savedPlaceIds={marks.savedPlaceIds} taste={marks} isQuiet={isQuiet}
      locate={getCurrentPosition} load={load} find={find} findNew={findNew} findArea={findArea} openFound={openFound}
      addHref={name => `/log?cafe=${encodeURIComponent(name)}`} logHref={p => `/log?place=${p.id}`} onOpen={href => router.push(href)}
      savePlace={async (p, saved) => {
        if (!userId) return
        await setPlaceSaved(createClient(), { place_id: p.id, user_id: userId, saved })
        router.refresh()
      }}
      loadPlaces={async (ids, from) => (await getPlacesByIds(createClient(), ids)).filter(p => Number(p.lat) !== 0 || Number(p.lng) !== 0).map(p => onMap(p, from))}
      sayClosed={(p, closed) => sayPlaceClosed(createClient(), p.id, closed)}
      fallback={FALLBACK} more={{ href: "/explore", label: "browse by drink, and your firsts" }}
    />
  )
}
