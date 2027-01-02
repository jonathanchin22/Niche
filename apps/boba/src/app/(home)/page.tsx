import { getServerSession } from "@niche/auth/server"
import { getHomeMarks, type HomeMarks } from "@niche/database"
import AppShell from "@/components/ui/AppShell"
import HomeMap from "@/components/home/HomeMap"
import { APP_ID } from "@/lib/boba"

const NO_MARKS: HomeMarks = { words: {}, friendPlaceIds: [], savedPlaceIds: [] }

/** Home is the map, signed in or not. People's words and names are only for people who've joined. */
export default async function HomePage() {
  const { supabase, user } = await getServerSession()
  const marks = user ? await getHomeMarks(supabase, { app_id: APP_ID, user_id: user.id }).catch(() => NO_MARKS) : NO_MARKS
  return (
    <AppShell full>
      <HomeMap userId={user?.id ?? null} marks={marks} />
    </AppShell>
  )
}
