import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { getServerSession } from "@niche/auth/server"
import { getCommunityCups, getFollowing, getFriendReviewsSince, getProfile, getUserReviews } from "@niche/database"
import AppShell from "@/components/ui/AppShell"
import PalateView from "@/components/palate/PalateView"
import { APP_ID, type Cup } from "@/lib/brew"
import { PALATE_WINDOW, readPalate, suggestForPalate, type Suggestion } from "@/lib/palate"

export const metadata: Metadata = { title: "Your palate — brew." }

export default async function MyPalatePage() {
  const { supabase, user } = await getServerSession()
  if (!user) redirect("/auth/login")

  const [profile, page, following] = await Promise.all([
    getProfile(supabase, user.id),
    getUserReviews(supabase, { user_id: user.id, app_id: APP_ID, limit: PALATE_WINDOW }),
    getFollowing(supabase, user.id).catch(() => []),
  ])
  if (!profile) notFound()

  const cups = page.data.map(i => i.review).filter(Boolean) as Cup[]
  const palate = readPalate(cups)
  const followingIds: string[] = following.map((p: { id: string }) => p.id)

  // "You'd probably love": friends' well-rated cups that share your notes,
  // cafés you haven't tried first. Falls back to cups from around brew,
  // labelled as such, so a newcomer still gets something.
  let suggestions: Suggestion<Cup>[] = []
  let from: "friends" | "community" = "friends"
  if (palate.ready && palate.loves.length > 0) {
    const visited = new Set(cups.map(c => c.place_id))
    const match = (candidates: Cup[]) => suggestForPalate(palate, candidates, { userId: user.id, visited })
    if (followingIds.length > 0) {
      const friendCups = await getFriendReviewsSince(supabase, { user_id: user.id, app_id: APP_ID, limit: 150, ids: followingIds }).catch(() => [])
      suggestions = match(friendCups as Cup[])
    }
    if (suggestions.length === 0) {
      const community = await getCommunityCups(supabase, { user_id: user.id, app_id: APP_ID, exclude: followingIds, limit: 40 }).catch(() => [])
      suggestions = match(community as Cup[])
      if (suggestions.length > 0) from = "community"
    }
  }

  return (
    <AppShell>
      <PalateView profile={profile} palate={palate} isOwn suggestions={suggestions} suggestionsFrom={from} followsAnyone={followingIds.length > 0} />
    </AppShell>
  )
}
