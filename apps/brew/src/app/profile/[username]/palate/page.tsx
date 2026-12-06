import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { getServerSession } from "@niche/auth/server"
import { getUserReviews, isBlocking } from "@niche/database"
import AppShell from "@/components/ui/AppShell"
import PalateView from "@/components/palate/PalateView"
import { APP_ID, type Cup } from "@/lib/brew"
import { PALATE_WINDOW, readPalate } from "@/lib/palate"

export function generateMetadata({ params }: { params: { username: string } }): Metadata {
  return { title: `${decodeURIComponent(params.username)}’s palate — brew.` }
}

export default async function FriendPalatePage({ params }: { params: { username: string } }) {
  const { supabase, user } = await getServerSession()
  if (!user) redirect("/auth/login")

  const username = decodeURIComponent(params.username)
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, username, display_name, avatar_url, bio, created_at")
    .eq("username", username)
    .maybeSingle()
  if (!profile) notFound()
  if (profile.id === user.id) redirect("/profile/palate")

  const blocked = await isBlocking(supabase, { blocker_id: user.id, blocked_id: profile.id }).catch(() => false)
  // Their profile explains the block and how to undo it.
  if (blocked) redirect(`/profile/${encodeURIComponent(profile.username)}`)

  const [theirs, mine] = await Promise.all([
    getUserReviews(supabase, { user_id: profile.id, app_id: APP_ID, limit: PALATE_WINDOW }),
    getUserReviews(supabase, { user_id: user.id, app_id: APP_ID, limit: PALATE_WINDOW }).catch(() => null),
  ])
  const cupsOf = (page: { data: { review?: unknown }[] }) => page.data.map(i => i.review).filter(Boolean) as Cup[]

  return (
    <AppShell>
      <PalateView
        profile={profile}
        palate={readPalate(cupsOf(theirs))}
        isOwn={false}
        viewerPalate={mine ? readPalate(cupsOf(mine)) : undefined}
      />
    </AppShell>
  )
}
