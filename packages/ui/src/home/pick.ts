import { isRated, steadyScore, type Rankable } from "./rank"

/** What you like, and what people have liked elsewhere. */
export interface Taste {
  /** Places you've logged at: never picked. */
  beenPlaceIds: readonly string[]
  /** Kinds of drink you score highly, favourite first. */
  favouriteKinds: readonly string[]
  /** Per place, other people's best score for each kind of drink. */
  kindScores: Readonly<Record<string, Readonly<Record<string, number>>>>
}

export const NO_TASTE: Taste = { beenPlaceIds: [], favouriteKinds: [], kindScores: {} }

/** Why a place was picked. Each is only given when it's true. */
export type PickReason =
  | { why: "taste"; kind: string; score: number }
  | { why: "friend" }
  | { why: "rated" }
  | { why: "fresh" }

export interface Picked<P> { place: P; reason: PickReason }

/** Worth a trip, but still a trip: nearer places are already on the map you open on. */
export const PICK_RANGE_M = { from: 2000, to: 15000 } as const
/** Someone's drink has to have scored this to be worth mentioning. */
const LOVED = 8
/** A place people are lukewarm about is never picked, whatever else is true of it. */
const DECENT = 7
const WELL_RATED = 7.5
/** Each day's pick comes from this many of the best, so it isn't the same place every day. */
const SHORTLIST = 5

/** Same day, same place, same number: a pick that changes daily without being random. */
function shuffle(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  return (h ^ (h >>> 13)) >>> 0
}

/**
 * One place a little way off to go and look at today: one that made your kind
 * of drink well, else one someone you follow has been to, else a well rated
 * one, else one nobody has rated. `keep` is the one already picked today.
 */
export function pickForYou<P extends Rankable & { id: string }>(
  places: readonly P[],
  { taste, friends, isQuiet, day, keep }: { taste: Taste; friends: ReadonlySet<string>; isQuiet: (p: P) => boolean; day: string; keep?: string | null },
): Picked<P> | null {
  const been = new Set(taste.beenPlaceIds)
  const reasonFor = (place: P): PickReason | null => {
    if (!isRated(place)) return isQuiet(place) ? null : { why: "fresh" }
    if (place.avg_score! < DECENT) return null
    const scores = taste.kindScores[place.id] ?? {}
    const kind = taste.favouriteKinds.find(k => (scores[k] ?? 0) >= LOVED)
    if (kind) return { why: "taste", kind, score: scores[kind]! }
    if (friends.has(place.id)) return { why: "friend" }
    return steadyScore(place) >= WELL_RATED ? { why: "rated" } : null
  }
  const options = places.flatMap((place): Picked<P>[] => {
    if (place.distance_m < PICK_RANGE_M.from || place.distance_m > PICK_RANGE_M.to || been.has(place.id)) return []
    const reason = reasonFor(place)
    return reason ? [{ place, reason }] : []
  })
  const kept = keep && options.find(o => o.place.id === keep)
  if (kept) return kept
  for (const why of ["taste", "friend", "rated", "fresh"] as const) {
    const tier = options.filter(o => o.reason.why === why)
    if (tier.length === 0) continue
    const best = why === "fresh" ? tier : tier.sort((a, b) => steadyScore(b.place) - steadyScore(a.place) || (a.place.id < b.place.id ? -1 : 1)).slice(0, SHORTLIST)
    return best.reduce((a, b) => (shuffle(day + b.place.id) < shuffle(day + a.place.id) ? b : a))
  }
  return null
}

/** The few words it carries on the map, and the line on its card. */
export function pickWords(reason: PickReason): { tag: string; line: string } {
  switch (reason.why) {
    case "taste": return { tag: "for you", line: `you love ${reason.kind}, and someone here gave theirs ${reason.score >= 9.95 ? "10" : reason.score.toFixed(1)}` }
    case "friend": return { tag: "for you", line: "someone you follow has been here" }
    case "rated": return { tag: "worth the trip", line: "well rated, a little further out" }
    case "fresh": return { tag: "go first?", line: "somewhere new, a little further out" }
  }
}
