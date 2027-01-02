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

/** How far a score may be drawn from its real spot: enough to sit beside a neighbour, no more. */
export const MAX_ROLL_PX = 46
/** Air between two scores side by side. */
const BESIDE_PX = 1
const ANGLES = 24

/** Where the scores are drawn: `at` for those with room, and `folded` for those without, by the one they sit behind. */
export interface Nestled { at: Map<string, { x: number; y: number }>; folded: Map<string, string[]> }

/**
 * Finds room for every score, like pearls settling in a cup. The best place
 * stays exactly where it is; one that would cover it rolls to the nearest free
 * spot beside it. Only when there's none close by does a place fold in behind
 * its better neighbour. `mustShow` (the one you tapped, then the one
 * that's calling) is never folded, unless they're on top of each other.
 */
export function nestleScores(pins: readonly ScorePin[], mustShow: readonly string[]): Nestled {
  const byScore = [...pins].sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1))
  const settled = settle(byScore)
  const first = mustShow.some(id => !settled.at.has(id) && byScore.some(p => p.id === id)) ? mustShow.flatMap(id => byScore.filter(p => p.id === id)) : []
  // Moving what you tapped would be jarring, so it only goes first when it would be hidden.
  return first.length > 0 ? settle([...first, ...byScore.filter(p => !first.includes(p))]) : settled
}

function settle(pins: readonly ScorePin[]): Nestled {
  const kept: ScorePin[] = []
  const at: Nestled["at"] = new Map()
  const folded: Nestled["folded"] = new Map()
  for (const p of pins) {
    const near = kept.filter(k => Math.hypot(k.x - p.x, k.y - p.y) < k.r + p.r + MAX_ROLL_PX)
    const free = (x: number, y: number) => near.every(k => Math.hypot(k.x - x, k.y - y) >= k.r + p.r)
    let spot = free(p.x, p.y) ? { x: p.x, y: p.y } : null
    if (!spot) {
      let best = MAX_ROLL_PX
      for (const k of near) {
        // Straight away from the neighbour first: that's the shortest way out.
        const away = Math.atan2(p.y - k.y, p.x - k.x)
        for (let i = 0; i < ANGLES; i++) {
          const a = away + (i * 2 * Math.PI) / ANGLES
          const x = k.x + Math.cos(a) * (k.r + p.r + BESIDE_PX)
          const y = k.y + Math.sin(a) * (k.r + p.r + BESIDE_PX)
          const roll = Math.hypot(x - p.x, y - p.y)
          if (roll < best - 1e-6 && free(x, y)) { best = roll; spot = { x, y } }
        }
      }
    }
    if (spot) {
      kept.push({ ...p, ...spot })
      at.set(p.id, spot)
      continue
    }
    const host = near.reduce((a, k) => (Math.hypot(k.x - p.x, k.y - p.y) < Math.hypot(a.x - p.x, a.y - p.y) ? k : a))
    folded.set(host.id, [...(folded.get(host.id) ?? []), p.id])
  }
  return { at, folded }
}

/** Where on a circle's edge a small badge keeps furthest from the others; top right when nothing's near. */
export function clearEdge(c: { x: number; y: number; r: number }, others: readonly { x: number; y: number; r: number }[]): { x: number; y: number } {
  let best = { x: 0, y: 0 }
  let most = -Infinity
  for (let i = 0; i < 8; i++) {
    const a = ((i - 1) * Math.PI) / 4
    const edge = { x: Math.cos(a) * c.r, y: Math.sin(a) * c.r }
    const room = Math.min(60, ...others.map(o => Math.hypot(o.x - c.x - edge.x, o.y - c.y - edge.y) - o.r))
    if (room > most + 0.5) { most = room; best = edge }
  }
  return best
}

/** The centre of a set of points (for placing a group's marker). */
export function centroid(points: { lat: number; lng: number }[]): { lat: number; lng: number } {
  let lat = 0
  let lng = 0
  for (const p of points) { lat += p.lat; lng += p.lng }
  return { lat: lat / points.length, lng: lng / points.length }
}
