import type { SupabaseClient } from "@supabase/supabase-js"
import type { AppId, Review } from "@niche/shared-types"

export interface ShopRef { name: string; google_place_id: string | null }

export type ShopLogRow = Pick<Review, "item_name"> & { toppings: string[] | null }

interface ShopRow { id: string; kind: string | null; google_place_id: string | null }

/**
 * Which of the places sharing a shop's name also share its menu: the shop
 * itself, and for a chain its other branches. Two unrelated independents with
 * the same name stay separate.
 */
export function placesSharingMenu(shop: ShopRef, sameName: readonly ShopRow[]): string[] {
  const self = sameName.find(p => p.google_place_id === shop.google_place_id)
  if (!self) return []
  if (self.kind !== "chain") return [self.id]
  return sameName.filter(p => p.kind === "chain").map(p => p.id)
}

/** What has been ordered at a shop (and, for a chain, its other branches), newest first. */
export async function getShopLogs(
  supabase: SupabaseClient,
  { app_id, shop, limit = 200 }: { app_id: AppId; shop: ShopRef; limit?: number }
): Promise<ShopLogRow[]> {
  const exactName = shop.name.replace(/[\\%_]/g, "\\$&")
  const { data: places, error: placesError } = await supabase
    .from("places")
    .select("id, kind, google_place_id")
    .eq("app_id", app_id)
    .ilike("name", exactName)
    .limit(100)
  if (placesError) throw placesError

  const ids = placesSharingMenu(shop, places ?? [])
  if (ids.length === 0) return []

  const { data, error } = await supabase
    .from("reviews")
    .select("item_name, toppings")
    .in("place_id", ids)
    .order("created_at", { ascending: false })
    .limit(limit)
  if (error) throw error
  return data ?? []
}
