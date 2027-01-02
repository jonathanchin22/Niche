import type { Metadata } from "next"
import { getServerSession } from "@niche/auth/server"
import { getProfile } from "@niche/database"
import AppShell from "@/components/ui/AppShell"
import ProfileView from "@/components/profile/ProfileView"

export const metadata: Metadata = { title: "you" }

export default async function ProfilePage({ searchParams }: { searchParams: { tab?: string } }) {
  const { supabase, user } = await getServerSession()
  if (!user) return null

  const profile = await getProfile(supabase, user.id)
  if (!profile) return null

  const tab = searchParams.tab === "try" || searchParams.tab === "cafes" || searchParams.tab === "ranked" ? searchParams.tab : "cups"
  return (
    <AppShell>
      <ProfileView supabase={supabase} viewerId={user.id} profile={profile} tab={tab} />
    </AppShell>
  )
}
