import type { Box } from "./names"

/** How close to the edge of the clear part of the map the pointer sits, and the room it leaves the "where you are" button. */
const INSET_PX = 32
const LOCATE_PX = 62
/** From further away than this, the map is looking at somewhere else entirely. */
export const EDGE_REACH_M = 40000

/**
 * Where on the edge of the clear part of the map to point to something that's
 * off it, and which way (degrees clockwise from right). Null when it's in view.
 */
export function edgePoint(target: { x: number; y: number }, clear: Box): { x: number; y: number; angle: number } | null {
  if (target.x >= clear.left && target.x <= clear.right && target.y >= clear.top && target.y <= clear.bottom) return null
  const box = { left: clear.left + INSET_PX, right: clear.right - INSET_PX, top: clear.top + INSET_PX, bottom: clear.bottom - INSET_PX - LOCATE_PX }
  if (box.left >= box.right || box.top >= box.bottom) return null
  const from = { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 }
  const dx = target.x - from.x
  const dy = target.y - from.y
  const reach = Math.min((box.right - box.left) / 2 / Math.abs(dx), (box.bottom - box.top) / 2 / Math.abs(dy))
  const x = from.x + dx * Math.min(reach, 1)
  const y = from.y + dy * Math.min(reach, 1)
  return { x, y, angle: (Math.atan2(target.y - y, target.x - x) * 180) / Math.PI }
}
