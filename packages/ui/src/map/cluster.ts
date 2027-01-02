/** A place where it sits on screen, in pixels. */
export interface ScreenPoint {
  id: string
  x: number
  y: number
  /** Never folded into a group: the selected place, or one with a score to show. */
  pinned: boolean
}

/** Places close enough on screen to be one tap target. */
export interface Cluster {
  /** Stable while the group keeps the same members. */
  key: string
  ids: string[]
}

/**
 * Groups points that would overlap on screen. Pinned points are always shown
 * on their own; the rest join the first unclaimed point (in id order, so the
 * result doesn't depend on load order) within `radiusPx` of them. A point
 * with no neighbours stays single.
 */
export function clusterPoints(points: ScreenPoint[], radiusPx: number): { singles: string[]; clusters: Cluster[] } {
  const singles: string[] = []
  const clusters: Cluster[] = []
  const loose = points.filter(p => !p.pinned).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  for (const p of points) if (p.pinned) singles.push(p.id)

  // A grid of radius-sized cells: neighbours are in the 3×3 cells around a point.
  const cellOf = (v: number) => Math.floor(v / radiusPx)
  const grid = new Map<string, ScreenPoint[]>()
  for (const p of loose) {
    const k = `${cellOf(p.x)}:${cellOf(p.y)}`
    const bucket = grid.get(k)
    if (bucket) bucket.push(p)
    else grid.set(k, [p])
  }

  const claimed = new Set<string>()
  const r2 = radiusPx * radiusPx
  for (const p of loose) {
    if (claimed.has(p.id)) continue
    claimed.add(p.id)
    const members = [p.id]
    const cx = cellOf(p.x)
    const cy = cellOf(p.y)
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const q of grid.get(`${cx + dx}:${cy + dy}`) ?? []) {
          if (claimed.has(q.id)) continue
          if ((q.x - p.x) ** 2 + (q.y - p.y) ** 2 <= r2) {
            claimed.add(q.id)
            members.push(q.id)
          }
        }
      }
    }
    if (members.length === 1) singles.push(p.id)
    else clusters.push({ key: `group:${members.length}:${members[0]}`, ids: members })
  }
  return { singles, clusters }
}

/** A reviewed place's score pin on screen: a circle of radius `r`. */
export interface ScorePin { id: string; x: number; y: number; r: number; score: number }

/** How big a score is drawn: the better the place, the bigger. */
export const scoreRadius = (score: number) => 18 + Math.min(4, Math.max(0, score - 6)) * 2.75

/**
 * Score pins that would cover a more important one: these shrink until you
 * zoom in. The selected place always keeps its size, then the best scores.
 */
export function crowdedScores(pins: readonly ScorePin[], selectedId: string | null): Set<string> {
  const rank = (p: ScorePin) => (p.id === selectedId ? Infinity : p.score)
  const kept: ScorePin[] = []
  const crowded = new Set<string>()
  for (const p of [...pins].sort((a, b) => rank(b) - rank(a) || (a.id < b.id ? -1 : 1))) {
    if (kept.some(k => Math.hypot(k.x - p.x, k.y - p.y) < k.r + p.r)) crowded.add(p.id)
    else kept.push(p)
  }
  return crowded
}

/** The centre of a set of points (for placing a group's marker). */
export function centroid(points: { lat: number; lng: number }[]): { lat: number; lng: number } {
  let lat = 0
  let lng = 0
  for (const p of points) { lat += p.lat; lng += p.lng }
  return { lat: lat / points.length, lng: lng / points.length }
}
