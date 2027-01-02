/** What ranking needs to know about a place. */
export interface Rankable { avg_score: number | null; review_count: number; distance_m: number }

export const isRated = (p: Rankable) => p.review_count > 0 && p.avg_score != null

/** A score that trusts two reviews less than twenty: pulled toward a middling 7 until there are a few. */
export const steadyScore = (p: Rankable) => ((p.avg_score ?? 0) * p.review_count + 7 * 2) / (p.review_count + 2)

/** Rated places first, best first; then everywhere else, nearest first; quiet ones (big chains nobody has logged) last. */
export function rankPlaces<T extends Rankable>(places: readonly T[], isQuiet: (p: T) => boolean): T[] {
  const tier = (p: T) => (isRated(p) ? 0 : isQuiet(p) ? 2 : 1)
  return [...places].sort((a, b) =>
    tier(a) - tier(b) || (isRated(a) && isRated(b) ? steadyScore(b) - steadyScore(a) : 0) || a.distance_m - b.distance_m)
}
