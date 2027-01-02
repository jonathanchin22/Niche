import type { AppId } from "@niche/shared-types"

type SupabaseClient = any // eslint-disable-line @typescript-eslint/no-explicit-any

export interface HomeMarks {
  /** The kindest words about each place: the note on its best-scored log. */
  words: Record<string, { text: string; by: string | null }>
  /** Places you or someone you follow has logged at. */
  friendPlaceIds: string[]
  /** Places on your "want to try" list, or with a drink that is. */
  savedPlaceIds: string[]
  /** Places you've logged at yourself. */
  beenPlaceIds: string[]
  /** Kinds of drink you score highly, favourite first. */
  favouriteKinds: string[]
  /** Per place, other people's best score for each kind of drink. */
  kindScores: Record<string, Record<string, number>>
}

/** What home knows about someone who hasn't joined. */
export const NO_MARKS: HomeMarks = { words: {}, friendPlaceIds: [], savedPlaceIds: [], beenPlaceIds: [], favouriteKinds: [], kindScores: {} }

/** Kinds of drink worth comparing between people, the most telling first: an oolong milk tea says more as oolong. */
const KINDS = [
  "matcha", "hojicha", "oolong", "taro", "jasmine", "earl grey", "thai tea", "brown sugar", "yakult", "cheese foam", "fruit tea", "black tea", "green tea", "milk tea",
  "pour over", "cold brew", "cortado", "gibraltar", "flat white", "cappuccino", "macchiato", "mocha", "americano", "espresso", "latte",
] as const

export interface DrinkRow { user_id: string; place_id: string | null; category: string | null; item_name: string | null; score: number | string | null }

/** The kind of drink a log is, from its category or what they called it. */
export function drinkKind({ category, item_name }: Pick<DrinkRow, "category" | "item_name">): string | null {
  const said = ` ${item_name ?? ""} ${category ?? ""} `.toLowerCase().replace(/[^a-z]+/g, " ")
  return KINDS.find(k => said.includes(` ${k} `)) ?? null
}

/** A kind counts as a favourite when your scores for it average this. */
const FAVOURITE = 8

/** What you like and where you've been, and what other people scored the same kinds of drink elsewhere. */
export function tasteFrom(rows: readonly DrinkRow[], userId: string): Pick<HomeMarks, "beenPlaceIds" | "favouriteKinds" | "kindScores"> {
  const been = new Set<string>()
  const mine = new Map<string, { sum: number; n: number }>()
  const kindScores: HomeMarks["kindScores"] = {}
  for (const r of rows) {
    const own = r.user_id === userId
    if (own && r.place_id) been.add(r.place_id)
    const kind = drinkKind(r)
    if (!kind || r.score == null) continue
    const score = Number(r.score)
    if (own) {
      const was = mine.get(kind) ?? { sum: 0, n: 0 }
      mine.set(kind, { sum: was.sum + score, n: was.n + 1 })
    } else if (r.place_id) {
      const at = (kindScores[r.place_id] ??= {})
      at[kind] = Math.max(at[kind] ?? 0, score)
    }
  }
  const favouriteKinds = [...mine].map(([kind, { sum, n }]) => ({ kind, n, mean: sum / n })).filter(k => k.mean >= FAVOURITE)
    .sort((a, b) => b.mean - a.mean || b.n - a.n || (a.kind < b.kind ? -1 : 1)).map(k => k.kind)
  return { beenPlaceIds: [...been], favouriteKinds, kindScores }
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

const DRINK_COLUMNS = "user_id, place_id, category, item_name, score"

/** What the map home knows beyond the places themselves. Blocked people's logs are already hidden by the database. */
export async function getHomeMarks(supabase: SupabaseClient, { app_id, user_id }: { app_id: AppId; user_id: string }): Promise<HomeMarks> {
  const { data: follows } = await supabase.from("follows").select("following_id").eq("follower_id", user_id)
  const circle = [user_id, ...(follows ?? []).map((f: { following_id: string }) => f.following_id)]
  const [notes, been, saves, placeSaves, mine, others] = await Promise.all([
    supabase.from("reviews").select("place_id, note, user:profiles!reviews_user_id_fkey(username)")
      .eq("app_id", app_id).not("note", "is", null).order("score", { ascending: false }).limit(500),
    supabase.from("reviews").select("place_id").eq("app_id", app_id).in("user_id", circle).limit(1000),
    supabase.from("review_saves").select("review:reviews!review_saves_review_id_fkey(place_id, app_id)").eq("user_id", user_id).limit(300),
    supabase.from("place_saves").select("place_id").eq("user_id", user_id).limit(300),
    supabase.from("reviews").select(DRINK_COLUMNS).eq("app_id", app_id).eq("user_id", user_id).limit(1000),
    supabase.from("reviews").select(DRINK_COLUMNS).eq("app_id", app_id).neq("user_id", user_id).gte("score", FAVOURITE).order("created_at", { ascending: false }).limit(1000),
  ])
  const ids = (list: (string | null | undefined)[]) => [...new Set(list.filter((id): id is string => !!id))]
  return {
    ...tasteFrom([...(mine.data ?? []), ...(others.data ?? [])], user_id),
    words: bestWords(notes.data ?? []),
    friendPlaceIds: ids((been.data ?? []).map((r: { place_id: string | null }) => r.place_id)),
    savedPlaceIds: ids([
      ...(placeSaves.data ?? []).map((r: { place_id: string }) => r.place_id),
      ...(saves.data ?? []).filter((s: { review: { app_id: AppId } | null }) => s.review?.app_id === app_id).map((s: { review: { place_id: string } }) => s.review.place_id),
    ]),
  }
}
