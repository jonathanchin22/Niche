import type { Metadata } from "next"
import { getServerSession } from "@niche/auth/server"
import { getProfile } from "@niche/database"
import AppShell from "@/components/ui/AppShell"
import EditMyProfile from "./EditMyProfile"

export const metadata: Metadata = { title: "edit profile" }

export default async function EditProfilePage() {
  const { supabase, user } = await getServerSession()
  if (!user) return null
  const profile = await getProfile(supabase, user.id)
  if (!profile) return null
  return (
    <AppShell nav={false}>
      <EditMyProfile userId={user.id} username={profile.username} photo={profile.avatar_url ?? null}
        fields={{ display_name: profile.display_name ?? "", bio: profile.bio ?? "", location: profile.location ?? "" }} />
    </AppShell>
  )
}
