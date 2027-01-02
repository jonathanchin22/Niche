import { redirect } from "next/navigation"
import { getServerSession } from "@niche/auth/server"
import { getProfile } from "@niche/database"
import AppShell from "@/components/ui/AppShell"
import PalateView from "@/components/palate/PalateView"

export const metadata = { title: "Your palate — brew." }

export default async function PalatePage() {
  const { supabase, user } = await getServerSession()
  if (!user) redirect("/auth/login")

  const profile = await getProfile(supabase, user.id)
  if (!profile) redirect("/profile")

  return (
    <AppShell>
      <PalateView supabase={supabase} viewerId={user.id} profile={profile} />
    </AppShell>
  )
}
