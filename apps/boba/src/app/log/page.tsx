import { getServerSession } from "@niche/auth/server"
import { getPlaceById, getUserReviews } from "@niche/database"
import type { Place } from "@niche/shared-types"
import AppShell from "@/components/ui/AppShell"
import ReviewForm, { type RecentPlace } from "@/components/review/ReviewForm"
import { APP_ID, isHomePlace, type Cup } from "@/lib/boba"
import { recentOrders } from "@/lib/orders"

function toRecent(p: Pick<Place, "id" | "name" | "address" | "city" | "state" | "lat" | "lng" | "google_place_id">): RecentPlace {
  return {
    id: p.id, name: p.name, address: p.address ?? "", city: p.city ?? "", state: p.state ?? "",
    lat: Number(p.lat ?? 0), lng: Number(p.lng ?? 0), google_place_id: p.google_place_id ?? null,
  }
}

export default async function LogPage({ searchParams }: { searchParams: { place?: string; cafe?: string; drink?: string } }) {
  const { supabase, user } = await getServerSession()
  if (!user) return null

  const [{ data: recent }, place] = await Promise.all([
    getUserReviews(supabase, { user_id: user.id, app_id: APP_ID, limit: 30 }).catch(() => ({ data: [] })),
    searchParams.place ? getPlaceById(supabase, searchParams.place) : Promise.resolve(null),
  ])
  const cups = recent.map(item => item.review as Cup | undefined).filter((c): c is Cup => !!c)

  // Quick picks: the last few distinct shops this person logged at.
  const seen = new Set<string>()
  const recentPlaces: RecentPlace[] = []
  for (const cup of cups) {
    const p = cup.place as Place | undefined
    if (!p || isHomePlace(p) || seen.has(p.id)) continue
    seen.add(p.id)
    recentPlaces.push(toRecent(p))
    if (recentPlaces.length === 3) break
  }

  // "Order it again": every order they've logged lately, with where they had it,
  // so the form can show them before a shop is picked and narrow once one is.
  const pastOrders = recentOrders(
    cups.filter(c => c.place).map(c => {
      const p = c.place as Place
      return {
        ...c,
        where: isHomePlace(p) ? ("home" as const) : toRecent(p),
        whereKey: isHomePlace(p) ? "home" : p.id,
      }
    }),
    12,
  )

  return (
    <AppShell nav={false}>
      <ReviewForm userId={user.id} recentPlaces={recentPlaces} pastOrders={pastOrders}
        initialPlace={place && !isHomePlace(place) ? toRecent(place) : null}
        initialName={searchParams.cafe?.slice(0, 120)}
        initialDrink={searchParams.drink?.slice(0, 120)} />
    </AppShell>
  )
}
