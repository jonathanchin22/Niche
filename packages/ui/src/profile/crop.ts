/** Cropping a photo to a square frame: how big it's drawn, how far it can be dragged, and what to draw. */
export interface Size { width: number; height: number }
export interface Point { x: number; y: number }

export const MAX_ZOOM = 4

/** The photo's size when it just covers the frame, times the zoom. */
export function drawnSize(photo: Size, frame: number, zoom: number): Size {
  const cover = Math.max(frame / photo.width, frame / photo.height)
  return { width: photo.width * cover * zoom, height: photo.height * cover * zoom }
}

/** Keeps the frame filled: an offset from centre no further than the photo's edge. */
export function keepInside(at: Point, drawn: Size, frame: number): Point {
  const reach = { x: Math.max(0, (drawn.width - frame) / 2), y: Math.max(0, (drawn.height - frame) / 2) }
  return { x: Math.min(reach.x, Math.max(-reach.x, at.x)), y: Math.min(reach.y, Math.max(-reach.y, at.y)) }
}

/** Where to draw the photo on an `out`-pixel square so it matches what the frame showed. */
export function drawBox(at: Point, drawn: Size, frame: number, out: number) {
  const k = out / frame
  return { x: ((frame - drawn.width) / 2 + at.x) * k, y: ((frame - drawn.height) / 2 + at.y) * k, width: drawn.width * k, height: drawn.height * k }
}

export const between = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export const clampZoom = (zoom: number) => Math.min(MAX_ZOOM, Math.max(1, zoom))
