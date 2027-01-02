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
  /** With no clear side, its name may go over minor marks: a rated place matters more than an unrated dot. */
  overMinor?: boolean
}

export interface Box { left: number; right: number; top: number; bottom: number }
export interface Obstacle { x: number; y: number; r: number; minor?: boolean }

export const SIDES: readonly Side[] = ["below", "right", "left", "above"]
const GAP = 3
/** Room kept between names, across and down, so they read one at a time. */
const AIR = { x: 14, y: 12 }
/** Names may sit this close to another pin. */
export const SNUG = { x: 3, y: 1 }

/** Where a name's box goes for a side (the CSS in places-map.css does the same). */
export function nameBox({ x, y, r, w, h }: Omit<NamedPin, "id" | "rank">, side: Side): Box {
  if (side === "below") return { left: x - w / 2, right: x + w / 2, top: y + r + GAP, bottom: y + r + GAP + h }
  if (side === "above") return { left: x - w / 2, right: x + w / 2, top: y - r - GAP - h, bottom: y - r - GAP }
  if (side === "right") return { left: x + r + GAP, right: x + r + GAP + w, top: y - h / 2, bottom: y + h / 2 }
  return { left: x - r - GAP - w, right: x - r - GAP, top: y - h / 2, bottom: y + h / 2 }
}

export const markBox = (o: Omit<Obstacle, "minor">): Box => ({ left: o.x - o.r, right: o.x + o.r, top: o.y - o.r, bottom: o.y + o.r })
export const overlaps = (a: Box, b: Box, room: { x: number; y: number }) => a.left < b.right + room.x && a.right > b.left - room.x && a.top < b.bottom + room.y && a.bottom > b.top - room.y

/** The map's size, and how much of its top and bottom is under something else. */
export interface Screen { width: number; height: number; coveredAbove?: number; coveredBelow?: number }
export const inSight = (b: Box, s: Screen) => b.left >= 2 && b.right <= s.width - 2 && b.top >= 2 + (s.coveredAbove ?? 0) && b.bottom <= s.height - 2 - (s.coveredBelow ?? 0)

/**
 * As many names as fit: each tries below, right, left, then above its pin, and
 * is left out if it would crowd another name, cover a pin, leave the screen or
 * go under what covers its top and bottom. Most important first, so crowding hides the least important names.
 */
export function placeNames(pins: readonly NamedPin[], obstacles: readonly Obstacle[], screen: Screen): Map<string, Side> {
  const placed = new Map<string, Side>()
  const names: Box[] = []
  const marks = obstacles.map(markBox)
  const major = obstacles.filter(o => !o.minor).map(markBox)
  const onScreen = (b: Box) => inSight(b, screen)
  for (const p of [...pins].sort((a, b) => a.rank - b.rank || (a.id < b.id ? -1 : 1))) {
    if (p.x < -p.r || p.y < -p.r || p.x > screen.width + p.r || p.y > screen.height + p.r) continue
    const clearOf = (these: readonly Box[]) => SIDES.find(s => {
      const box = nameBox(p, s)
      return onScreen(box) && !names.some(n => overlaps(box, n, AIR)) && !these.some(m => overlaps(box, m, SNUG))
    })
    const side = clearOf(marks) ?? (p.overMinor ? clearOf(major) : undefined) ?? (p.rank === 0 ? "below" : null)
    if (!side) continue
    placed.set(p.id, side)
    names.push(nameBox(p, side))
  }
  return placed
}

/** A shop's name without the city it's in, which the map already shows: "Ding Tea - Tustin" in Tustin is "Ding Tea". */
export function shortName(name: string, city?: string | null): string {
  const town = city?.trim().toLowerCase()
  if (!town || !name.toLowerCase().endsWith(town)) return name
  const before = name.slice(0, -town.length)
  const rest = before.replace(/[\s\-–—,|@(]+$/, "")
  // "Irvine" alone is its name, and "Newtustin" isn't "New" in Tustin.
  return rest && rest !== before ? rest : name
}

/** Square tiles of `size` covering the boxes, by their centres: what the base map's own names keep clear of. */
export function tilesOver(boxes: readonly Box[], size: number): { x: number; y: number }[] {
  return boxes.flatMap(b => {
    const across = Math.max(1, Math.ceil((b.right - b.left) / size))
    const down = Math.max(1, Math.ceil((b.bottom - b.top) / size))
    return Array.from({ length: across * down }, (_, i) => ({
      x: b.left + ((i % across) + 0.5) * ((b.right - b.left) / across),
      y: b.top + (Math.floor(i / across) + 0.5) * ((b.bottom - b.top) / down),
    }))
  })
}
