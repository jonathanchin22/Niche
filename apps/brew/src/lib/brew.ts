import { formatDistanceToNowStrict } from "date-fns"
import type { Review, User } from "@niche/shared-types"

export const APP_ID = "brew" as const

/** Home-brew logs share one place row per app (see ReviewForm). */
export const HOME_PLACE_ID = "brew_home"
export const HOME_PLACE = { name: "Brewed at home", address: "", city: "home", state: "home", country: "", lat: 0, lng: 0, google_place_id: HOME_PLACE_ID }

// Drink types we recognise in the name, used for category (and the no-photo doodle).
const CATEGORIES = [
  "flat white", "pour over", "cold brew", "cortado", "cappuccino", "latte", "espresso",
  "americano", "macchiato", "mocha", "aeropress", "filter", "matcha", "gibraltar",
] as const

export function inferCategory(drink: string) {
  const text = drink.toLowerCase()
  return CATEGORIES.find(c => text.includes(c)) ?? null
}

export function isHomePlace(place: { google_place_id?: string | null } | null | undefined) {
  return place?.google_place_id === HOME_PLACE_ID
}

export function placeLabel(place: { name?: string | null; city?: string | null; google_place_id?: string | null } | null | undefined) {
  if (!place) return ""
  if (isHomePlace(place)) return "at home"
  return [place.name, place.city].filter(Boolean).join(", ")
}

export function formatScore(score: number | string | null | undefined) {
  const n = Number(score)
  return Number.isFinite(n) ? n.toFixed(1) : "–"
}

/** "2h ago", "3d ago" — short, for meta lines. */
export function timeAgo(date: string) {
  if (Date.now() - new Date(date).getTime() < 60_000) return "just now"
  return formatDistanceToNowStrict(new Date(date), { addSuffix: false })
    .replace(/ seconds?/, "s").replace(/ minutes?/, "m").replace(/ hours?/, "h")
    .replace(/ days?/, "d").replace(/ months?/, "mo").replace(/ years?/, "y") + " ago"
}

// ─── Shapes the brew screens read ─────────────────────────────────────────────
// The shared database package returns loosely-typed rows; these describe what
// its brew queries actually select (see REVIEW_CARD_SELECT in @niche/database).
export type Person = Pick<User, "id" | "username" | "display_name" | "avatar_url">

export interface CupPlace {
  id: string
  name: string
  city?: string | null
  state?: string | null
  cover_image_url?: string | null
  google_place_id?: string | null
  lat?: number | null
  lng?: number | null
}

export type Cup = Omit<Review, "user" | "place"> & {
  user?: Person | null
  profile?: Person | null
  place?: CupPlace | null
}

export interface CupComment {
  id: string
  body: string
  created_at: string
  user_id: string
  user?: Person | null
}

export type Profile = Person & { bio?: string | null; created_at?: string; location?: string | null }
