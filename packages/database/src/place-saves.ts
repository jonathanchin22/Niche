import type { SupabaseClient } from "@supabase/supabase-js"
import type { AppId, Place } from "@niche/shared-types"

interface Mine { place_id: string; user_id: string }

/** Your saved drinks from a place: they put it on your list too. */
async function savedDrinksAt(supabase: SupabaseClient, { place_id, user_id }: Mine): Promise<string[]> {
  const { data, error } = await supabase.from("review_saves").select("review_id, review:reviews!review_saves_review_id_fkey!inner(place_id)")
    .eq("user_id", user_id).eq("review.place_id", place_id)
  if (error) throw error
  return (data ?? []).map(r => r.review_id as string)
}

/** Whether a place is on your "want to try" list, itself or through a drink you saved there. */
export async function isPlaceSaved(supabase: SupabaseClient, mine: Mine): Promise<boolean> {
  const [{ data, error }, drinks] = await Promise.all([
    supabase.from("place_saves").select("place_id").eq("place_id", mine.place_id).eq("user_id", mine.user_id).maybeSingle(),
    savedDrinksAt(supabase, mine),
  ])
  if (error) throw error
  return !!data || drinks.length > 0
}

/** Puts a place on your "want to try" list, or takes it off along with any drinks saved there. */
export async function setPlaceSaved(supabase: SupabaseClient, { place_id, user_id, saved }: Mine & { saved: boolean }): Promise<void> {
  if (saved) {
    const { error } = await supabase.from("place_saves").upsert({ place_id, user_id }, { onConflict: "user_id,place_id", ignoreDuplicates: true })
    if (error) throw error
    return
  }
  const { error } = await supabase.from("place_saves").delete().eq("place_id", place_id).eq("user_id", user_id)
  if (error) throw error
  const drinks = await savedDrinksAt(supabase, { place_id, user_id })
  if (drinks.length === 0) return
  const { error: drinksError } = await supabase.from("review_saves").delete().eq("user_id", user_id).in("review_id", drinks)
  if (drinksError) throw drinksError
}

/** Places on your list, newest first. */
export async function getSavedPlaces(supabase: SupabaseClient, { user_id, app_id, limit = 100 }: { user_id: string; app_id: AppId; limit?: number }): Promise<Place[]> {
  const { data, error } = await supabase.from("place_saves").select("created_at, place:places!inner(*)")
    .eq("user_id", user_id).eq("place.app_id", app_id).order("created_at", { ascending: false }).limit(limit)
  if (error) throw error
  return (data ?? []).map(r => r.place as unknown as Place)
}

/** Places by id, for showing a list on the map. Ones that have closed are left out. */
export async function getPlacesByIds(supabase: SupabaseClient, ids: readonly string[]): Promise<Place[]> {
  if (ids.length === 0) return []
  const { data, error } = await supabase.from("places").select("*").in("id", ids.slice(0, 200)).eq("closed", false)
  if (error) throw error
  return data ?? []
}
