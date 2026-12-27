import { notFound, redirect } from "next/navigation"
import { getServerSession } from "@niche/auth/server"
import { isBlocking } from "@niche/database"
import AppShell from "@/components/ui/AppShell"
import SweetSpotView from "@/components/sweetSpot/SweetSpotView"

export default async function FriendSweetSpotPage({ params }: { params: { username: string } }) {
  const { supabase, user } = await getServerSession()
  if (!user) redirect("/auth/login")

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, username, display_name, avatar_url, bio, location, created_at")
    .eq("username", decodeURIComponent(params.username))
    .maybeSingle()
  if (!profile) notFound()
  if (profile.id === user.id) redirect("/sweet-spot")
  // Blocking hides someone's sips everywhere, so there's no sweet spot to read either.
  if (await isBlocking(supabase, { blocker_id: user.id, blocked_id: profile.id }).catch(() => false)) {
    redirect(`/profile/${profile.username}`)
  }

  return (
    <AppShell>
      <SweetSpotView supabase={supabase} viewerId={user.id} profile={profile} />
    </AppShell>
  )
}
