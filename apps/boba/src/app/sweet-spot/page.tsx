import { redirect } from "next/navigation"
import { getServerSession } from "@niche/auth/server"
import { getProfile } from "@niche/database"
import AppShell from "@/components/ui/AppShell"
import SweetSpotView from "@/components/sweetSpot/SweetSpotView"

export const metadata = { title: "Your sweet spot — boba!" }

export default async function SweetSpotPage() {
  const { supabase, user } = await getServerSession()
  if (!user) redirect("/auth/login")

  const profile = await getProfile(supabase, user.id)
  if (!profile) redirect("/profile")

  return (
    <AppShell>
      <SweetSpotView supabase={supabase} viewerId={user.id} profile={profile} />
    </AppShell>
  )
}
