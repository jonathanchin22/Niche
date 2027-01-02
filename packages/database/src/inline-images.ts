import type { SupabaseClient } from "@supabase/supabase-js"

// Not SVG: it can carry scripts.
const SAFE = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"])
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

/** An older photo that lives in the database rather than in storage (migration 018). */
export async function getInlineImage(supabase: SupabaseClient, id: string): Promise<{ mime: string; bytes: Uint8Array } | null> {
  if (!UUID.test(id)) return null
  const { data } = await supabase.from("inline_images").select("mime, data").eq("id", id).maybeSingle()
  if (!data || !SAFE.has(data.mime)) return null
  return { mime: data.mime, bytes: Uint8Array.from(atob(data.data), c => c.charCodeAt(0)) }
}

/** The answer to GET /api/image/<id>. These never change, so browsers may keep them. */
export async function inlineImageResponse(supabase: SupabaseClient, id: string): Promise<Response> {
  const image = await getInlineImage(supabase, id)
  if (!image) return new Response("Not found", { status: 404 })
  return new Response(image.bytes as BodyInit, { headers: { "Content-Type": image.mime, "X-Content-Type-Options": "nosniff", "Cache-Control": "public, max-age=31536000, immutable" } })
}
