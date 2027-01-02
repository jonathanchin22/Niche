import type { SupabaseClient } from "@supabase/supabase-js"
import type { AppId } from "@niche/shared-types"

const BUCKET = "review-images"

/** Where a photo of ours is stored, from its public address. Null for anyone else's. */
export function storedPath(url: string | null, user_id: string): string | null {
  const path = url?.split(`/object/public/${BUCKET}/`)[1]
  return path && path.split("/")[1] === user_id ? decodeURIComponent(path) : null
}

/** Saves your profile. `photo`: a new one, null to go without, undefined to keep what's there. */
export async function saveProfile(supabase: SupabaseClient, { user_id, app_id, fields, photo, current }: {
  user_id: string
  app_id: AppId
  fields: { display_name: string; bio: string; location: string }
  photo: Blob | null | undefined
  /** The photo they have now, tidied away once it's replaced. */
  current: string | null
}): Promise<void> {
  const updates: Record<string, string | null> = { display_name: fields.display_name, bio: fields.bio || null, location: fields.location || null }
  if (photo === null) updates.avatar_url = null
  if (photo) {
    // A new name each time, so no one is shown a cached old photo.
    const path = `${app_id}/${user_id}/avatar-${Date.now()}.jpg`
    const { error } = await supabase.storage.from(BUCKET).upload(path, photo, { contentType: "image/jpeg", cacheControl: "31536000" })
    if (error) throw error
    updates.avatar_url = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
  }
  const { error } = await supabase.from("profiles").update(updates).eq("id", user_id)
  if (error) throw error
  const old = photo === undefined ? null : storedPath(current, user_id)
  if (old) await supabase.storage.from(BUCKET).remove([old])
}
