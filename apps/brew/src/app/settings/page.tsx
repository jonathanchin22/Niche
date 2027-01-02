import type { Metadata } from "next"
import { getServerSession } from "@niche/auth/server"
import { getBlockedUsers } from "@niche/database"
import AppShell from "@/components/ui/AppShell"
import BackButton from "@/components/ui/BackButton"
import { PageTitle } from "@/components/ui/Primitives"
import SettingsClient from "./SettingsClient"

export const metadata: Metadata = { title: "settings" }

export default async function SettingsPage() {
  const { supabase, user } = await getServerSession()
  if (!user) return null

  const blocked = await getBlockedUsers(supabase, user.id).catch(() => [])

  return (
    <AppShell nav={false}>
      <div style={{ padding: "40px 12px 0", marginBottom: -36 }}><BackButton fallback="/profile" /></div>
      <PageTitle>settings</PageTitle>
      <SettingsClient userId={user.id} email={user.email} blocked={blocked} editProfileHref="/profile/edit" />
    </AppShell>
  )
}
