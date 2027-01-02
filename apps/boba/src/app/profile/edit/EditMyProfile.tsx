"use client"

import { track } from "@niche/analytics"
import { useRouter } from "next/navigation"
import { createClient } from "@niche/auth/client"
import { saveProfile } from "@niche/database"
import { EditProfile, type ProfileFields } from "@niche/ui/profile"
import { APP_ID } from "@/lib/boba"

export default function EditMyProfile({ userId, username, photo, fields }: { userId: string; username: string; photo: string | null; fields: ProfileFields }) {
  const router = useRouter()
  return (
    <EditProfile username={username} photo={photo} fields={fields} bioHint="matcha first, questions later" onCancel={() => router.push("/profile")}
      onSave={async (next, newPhoto) => {
        await saveProfile(createClient(), { user_id: userId, app_id: APP_ID, fields: next, photo: newPhoto, current: photo })
        track("profile_saved", { photo_changed: newPhoto !== undefined })
        router.push("/profile")
        router.refresh()
      }} />
  )
}
