import { notFound, redirect } from "next/navigation"
import { getServerSession } from "@niche/auth/server"
import { isBlocking } from "@niche/database"
import AppShell from "@/components/ui/AppShell"
import PalateView from "@/components/palate/PalateView"

export default async function FriendPalatePage({ params }: { params: { username: string } }) {
  const { supabase, user } = await getServerSession()
  if (!user) redirect("/auth/login")

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, username, display_name, avatar_url, bio, location, created_at")
    .eq("username", decodeURIComponent(params.username))
    .maybeSingle()
  if (!profile) notFound()
  if (profile.id === user.id) redirect("/palate")
  // Blocking hides someone's cups everywhere, so there's no palate to read either.
  if (await isBlocking(supabase, { blocker_id: user.id, blocked_id: profile.id }).catch(() => false)) {
    redirect(`/profile/${profile.username}`)
  }

  return (
    <AppShell>
      <PalateView supabase={supabase} viewerId={user.id} profile={profile} />
    </AppShell>
  )
}
