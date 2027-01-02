import type { SupabaseClient } from "@supabase/supabase-js"
import type { AppId } from "@niche/shared-types"
import { storedPath } from "./profile"

const BUCKET = "review-images"

/** Stores photos and returns their addresses, in order. All or none: if one fails, the rest are tidied away. */
export async function uploadReviewPhotos(supabase: SupabaseClient, { app_id, user_id, photos }: { app_id: AppId; user_id: string; photos: Blob[] }): Promise<string[]> {
  const stamp = Date.now()
  const paths = photos.map((_, i) => `${app_id}/${user_id}/${stamp}-${i}.jpg`)
  const results = await Promise.all(photos.map((photo, i) =>
    supabase.storage.from(BUCKET).upload(paths[i]!, photo, { contentType: "image/jpeg", cacheControl: "31536000" })))
  if (results.some(r => r.error)) {
    const stored = paths.filter((_, i) => !results[i]!.error)
    if (stored.length > 0) await supabase.storage.from(BUCKET).remove(stored)
    throw new Error("Your photo didn’t upload. Try again.")
  }
  return paths.map(path => supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl)
}

/** Tidies away files for photos no longer on a review. Only your own. */
export async function removeReviewPhotos(supabase: SupabaseClient, { user_id, urls }: { user_id: string; urls: string[] }): Promise<void> {
  const paths = urls.map(url => storedPath(url, user_id)).filter((p): p is string => p !== null)
  if (paths.length > 0) await supabase.storage.from(BUCKET).remove(paths)
}
