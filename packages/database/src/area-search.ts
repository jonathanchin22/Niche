import type { AppId } from "@niche/shared-types"
import { citiesFrom, splitQuery, toAreas, type Area, type KnownCity } from "./areas"
import type { LatLng } from "./nearby"
import { nominatim } from "./nominatim"

type SupabaseClient = any // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * Areas matching what someone typed, favouring ones near `near`. Call it when
 * they ask to go there, not on every keystroke: the service (OpenStreetMap's
 * Nominatim) is shared and doesn't allow search-as-you-type. Throws if it
 * can't be reached; returns [] if there's no such place.
 */
export async function findAreas(query: string, near: LatLng | null, { signal }: { signal?: AbortSignal } = {}): Promise<Area[]> {
  const params = new URLSearchParams({ q: query, format: "jsonv2", addressdetails: "1", limit: "6", layer: "address" })
  if (near) params.set("viewbox", [near.lng - 2.5, near.lat + 2.5, near.lng + 2.5, near.lat - 2.5].join(","))
  const res = await nominatim("search", params, signal)
  if (!res.ok) throw new Error(`area search failed: ${res.status}`)
  return toAreas(await res.json())
}

/** Cities we have places in that start with what they typed. Ours, so it's fine to ask as they type. */
export async function findKnownCities(supabase: SupabaseClient, { app_id, query, noun }: { app_id: AppId; query: string; noun: [string, string] }): Promise<KnownCity[]> {
  const { city } = splitQuery(query)
  if (city.length < 2) return []
  const { data, error } = await supabase.from("places").select("city, state, lat, lng")
    .eq("app_id", app_id).eq("relevant", true).eq("closed", false).ilike("city", `${city.replace(/[\\%_]/g, "\\$&")}%`).limit(1000)
  if (error) throw error
  return citiesFrom(data ?? [], noun).slice(0, 3)
}
