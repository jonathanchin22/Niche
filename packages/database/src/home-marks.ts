import type { AppId } from "@niche/shared-types"

type SupabaseClient = any // eslint-disable-line @typescript-eslint/no-explicit-any

export interface HomeMarks {
  /** The kindest words about each place: the note on its best-scored log. */
  words: Record<string, { text: string; by: string | null }>
  /** Places you or someone you follow has logged at. */
  friendPlaceIds: string[]
  /** Places of logs you've marked "want to try". */
  savedPlaceIds: string[]
}

interface NoteRow { place_id: string | null; note: string | null; user: { username: string | null } | null }

/** One note per place, from rows ordered best score first. */
export function bestWords(rows: readonly NoteRow[]): HomeMarks["words"] {
  const words: HomeMarks["words"] = {}
  for (const r of rows) {
    const text = r.note?.replace(/\s+/g, " ").trim()
    if (r.place_id && text && !words[r.place_id]) words[r.place_id] = { text: text.slice(0, 200), by: r.user?.username ?? null }
  }
  return words
}

/** What the map home knows beyond the places themselves. Blocked people's logs are already hidden by the database. */
export async function getHomeMarks(supabase: SupabaseClient, { app_id, user_id }: { app_id: AppId; user_id: string }): Promise<HomeMarks> {
  const { data: follows } = await supabase.from("follows").select("following_id").eq("follower_id", user_id)
  const circle = [user_id, ...(follows ?? []).map((f: { following_id: string }) => f.following_id)]
  const [notes, been, saves] = await Promise.all([
    supabase.from("reviews").select("place_id, note, user:profiles!reviews_user_id_fkey(username)")
      .eq("app_id", app_id).not("note", "is", null).order("score", { ascending: false }).limit(500),
    supabase.from("reviews").select("place_id").eq("app_id", app_id).in("user_id", circle).limit(1000),
    supabase.from("review_saves").select("review:reviews!review_saves_review_id_fkey(place_id, app_id)").eq("user_id", user_id).limit(300),
  ])
  const ids = (list: (string | null | undefined)[]) => [...new Set(list.filter((id): id is string => !!id))]
  return {
    words: bestWords(notes.data ?? []),
    friendPlaceIds: ids((been.data ?? []).map((r: { place_id: string | null }) => r.place_id)),
    savedPlaceIds: ids((saves.data ?? []).filter((s: { review: { app_id: AppId } | null }) => s.review?.app_id === app_id).map((s: { review: { place_id: string } }) => s.review.place_id)),
  }
}
