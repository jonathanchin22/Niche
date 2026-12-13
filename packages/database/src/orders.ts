import type { SupabaseClient } from "@supabase/supabase-js"
import type { AppId } from "@niche/shared-types"

/** One logged order at a place: just what was ordered and how it scored. */
export interface PlaceOrderRow {
  user_id: string
  item_name: string | null
  score: number
  taste_attributes: Record<string, unknown> | null
  toppings: string[] | null
  created_at: string
}

/**
 * Recent orders logged at one place, newest first, for "order it again"
 * while logging. Pass `place_id` when the place is already in the database,
 * or `google_place_id` for one picked from the nearby/map lookup (it may not
 * have a row yet, in which case there's nothing to return).
 *
 * Reviews are public apart from blocked pairs, and the select policy already
 * hides those (migration 011), so no extra filtering is needed here.
 */
export async function getPlaceOrders(
  supabase: SupabaseClient,
  { app_id, place_id, google_place_id, limit = 120 }: { app_id: AppId; place_id?: string | null; google_place_id?: string | null; limit?: number }
): Promise<PlaceOrderRow[]> {
  let id = place_id ?? null
  if (!id && google_place_id) {
    const { data, error } = await supabase
      .from("places")
      .select("id")
      .eq("app_id", app_id)
      .eq("google_place_id", google_place_id)
      .limit(1)
      .maybeSingle()
    if (error) throw error
    id = (data as { id: string } | null)?.id ?? null
  }
  if (!id) return []

  const { data, error } = await supabase
    .from("reviews")
    .select("user_id, item_name, score, taste_attributes, toppings, created_at")
    .eq("app_id", app_id)
    .eq("place_id", id)
    .not("item_name", "is", null)
    .order("created_at", { ascending: false })
    .limit(limit)
  if (error) throw error
  return (data ?? []) as PlaceOrderRow[]
}
