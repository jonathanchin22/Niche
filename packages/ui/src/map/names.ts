/** Which side of its pin a name sits on. */
export type Side = "below" | "above" | "right" | "left"

export interface NamedPin {
  id: string
  /** The pin's centre and radius on screen. */
  x: number
  y: number
  r: number
  /** The name's measured size. */
  w: number
  h: number
  /** Lower goes first; 0 is the selected place, whose name always shows. */
  rank: number
}

interface Box { left: number; right: number; top: number; bottom: number }
export interface Obstacle { x: number; y: number; r: number }

const SIDES: Side[] = ["below", "right", "left", "above"]
const GAP = 3

/** Where a name's box goes for a side (the CSS in places-map.css does the same). */
export function nameBox({ x, y, r, w, h }: Omit<NamedPin, "id" | "rank">, side: Side): Box {
  if (side === "below") return { left: x - w / 2, right: x + w / 2, top: y + r + GAP, bottom: y + r + GAP + h }
  if (side === "above") return { left: x - w / 2, right: x + w / 2, top: y - r - GAP - h, bottom: y - r - GAP }
  if (side === "right") return { left: x + r + GAP, right: x + r + GAP + w, top: y - h / 2, bottom: y + h / 2 }
  return { left: x - r - GAP - w, right: x - r - GAP, top: y - h / 2, bottom: y + h / 2 }
}

const overlaps = (a: Box, b: Box, g: [number, number] = [3, 1]) => a.left < b.right + g[0] && a.right > b.left - g[0] && a.top < b.bottom + g[1] && a.bottom > b.top - g[1]

/**
 * As many names as fit: each tries below, right, left, then above its pin, and
 * is left out if it would run into another name, cover a pin or leave the
 * screen. Most important first, so crowding hides the least important names.
 */
export function placeNames(pins: readonly NamedPin[], obstacles: readonly Obstacle[], screen: { width: number; height: number }): Map<string, Side> {
  const placed = new Map<string, Side>()
  const names: Box[] = []
  const marks: Box[] = obstacles.map(o => ({ left: o.x - o.r, right: o.x + o.r, top: o.y - o.r, bottom: o.y + o.r }))
  const onScreen = (b: Box) => b.left >= 2 && b.right <= screen.width - 2 && b.top >= (((globalThis as any).V ?? {}).top ?? 2) && b.bottom <= screen.height - 2
  for (const p of [...pins].sort((a, b) => a.rank - b.rank || (a.id < b.id ? -1 : 1))) {
    if (p.x < -p.r || p.y < -p.r || p.x > screen.width + p.r || p.y > screen.height + p.r) continue
    const side = SIDES.find(s => {
      const box = nameBox(p, s)
      return onScreen(box) && !names.some(n => overlaps(box, n, ((globalThis as any).V ?? {}).gap)) && !marks.some(m => overlaps(box, m))
    }) ?? (p.rank === 0 ? "below" : null)
    if (!side) continue
    placed.set(p.id, side)
    names.push(nameBox(p, side))
  }
  return placed
}
