import type { AppId, Review } from "@niche/shared-types"
import { normalizeInviteUsername } from "@niche/shared-types"

type SupabaseClient = any

export interface Inviter {
  id: string
  username: string
  display_name: string
  avatar_url: string | null
}

export interface InvitePreview {
  inviter: Inviter
  /** How many cups and cafés they've logged in this app. */
  cups: number
  cafes: number
  /** Their best three in this app (personal rank first, then score). */
  top: Review[]
}

const INVITER_SELECT = "id, username, display_name, avatar_url"

/** Looks up the person behind an invite link. Works signed out: profiles are public. */
export async function getInviter(supabase: SupabaseClient, rawUsername: unknown): Promise<Inviter | null> {
  const username = normalizeInviteUsername(rawUsername)
  if (!username) return null
  const { data, error } = await supabase
    .from("profiles")
    .select(INVITER_SELECT)
    .eq("username", username)
    .maybeSingle()
  if (error || !data) return null
  return data as Inviter
}

/**
 * What the invite page shows: who's inviting you and a taste of their taste.
 * Reviews are public (minus blocks), so this works for signed-out visitors.
 */
export async function getInvitePreview(
  supabase: SupabaseClient,
  { username, app_id }: { username: unknown; app_id: AppId }
): Promise<InvitePreview | null> {
  const inviter = await getInviter(supabase, username)
  if (!inviter) return null

  const { data, error } = await supabase
    .from("reviews")
    .select("id, app_id, user_id, place_id, score, personal_rank, category, item_name, image_urls, taste_attributes, toppings, created_at, place:places!reviews_place_id_fkey(id, name, city, state, google_place_id)")
    .eq("user_id", inviter.id)
    .eq("app_id", app_id)
    .order("created_at", { ascending: false })
    .limit(200)
  const rows: any[] = error ? [] : (data ?? [])

  const top = [...rows]
    .sort((a, b) => Number(b.personal_rank ?? b.score) - Number(a.personal_rank ?? a.score) || Number(b.score) - Number(a.score))
    .slice(0, 3) as Review[]

  return {
    inviter,
    cups: rows.length,
    cafes: new Set(rows.map(r => r.place_id)).size,
    top,
  }
}

export type InviteResult =
  | { status: "followed" | "already_following"; inviter: Inviter }
  | { status: "self"; inviter: Inviter }
  | { status: "not_found" }

/**
 * Accepts an invite as the signed-in user: follows the inviter (once). Never
 * makes the inviter follow back — that stays their choice, from the
 * "started following you" note in their activity. RLS refuses the follow if
 * either person has blocked the other.
 */
export async function acceptInvite(
  supabase: SupabaseClient,
  { user_id, username }: { user_id: string; username: unknown }
): Promise<InviteResult> {
  const inviter = await getInviter(supabase, username)
  if (!inviter) return { status: "not_found" }
  if (inviter.id === user_id) return { status: "self", inviter }

  const { data: existing } = await supabase
    .from("follows")
    .select("follower_id")
    .eq("follower_id", user_id)
    .eq("following_id", inviter.id)
    .maybeSingle()
  if (existing) return { status: "already_following", inviter }

  const { error } = await supabase
    .from("follows")
    .upsert({ follower_id: user_id, following_id: inviter.id }, { onConflict: "follower_id,following_id", ignoreDuplicates: true })
  if (error) throw error
  return { status: "followed", inviter }
}
