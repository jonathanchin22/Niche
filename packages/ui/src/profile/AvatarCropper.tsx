"use client"

import { useRef, useState, type PointerEvent } from "react"
import { Sheet } from "../feel"
import { MAX_ZOOM, between, clampZoom, drawBox, drawnSize, keepInside, type Point } from "./crop"

const FRAME = 280
const OUT = 512

/** Drag to place a photo in the circle; pinch or slide to zoom. Gives back a small square JPEG. */
export default function AvatarCropper({ src, onDone, onClose }: { src: string; onDone: (photo: Blob) => void; onClose: () => void }) {
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [zoom, setZoom] = useState(1)
  const [at, setAt] = useState<Point>({ x: 0, y: 0 })
  const [failed, setFailed] = useState(false)
  const fingers = useRef(new Map<number, Point>())
  const photo = img ? { width: img.naturalWidth, height: img.naturalHeight } : { width: FRAME, height: FRAME }
  const drawn = drawnSize(photo, FRAME, zoom)

  const place = (nextZoom: number, next: Point) => {
    setZoom(nextZoom)
    setAt(keepInside(next, drawnSize(photo, FRAME, nextZoom), FRAME))
  }
  const down = (e: PointerEvent<HTMLDivElement>) => {
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const was = fingers.current.get(e.pointerId)
    if (!was || !img) return
    const now = { x: e.clientX, y: e.clientY }
    const other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1]
    fingers.current.set(e.pointerId, now)
    // Two fingers: each moves the photo half as far, and the gap between them sets the zoom.
    const share = other ? 0.5 : 1
    const nextZoom = other ? clampZoom(zoom * (Math.max(1, between(now, other)) / Math.max(1, between(was, other)))) : zoom
    const grow = nextZoom / zoom
    place(nextZoom, { x: at.x * grow + (now.x - was.x) * share, y: at.y * grow + (now.y - was.y) * share })
  }
  const up = (e: PointerEvent<HTMLDivElement>) => { fingers.current.delete(e.pointerId) }

  const use = (close: () => void) => {
    const canvas = document.createElement("canvas")
    canvas.width = canvas.height = OUT
    const ctx = canvas.getContext("2d")
    if (!ctx || !img) { setFailed(true); return }
    const b = drawBox(at, drawn, FRAME, OUT)
    ctx.fillStyle = "#fff"
    ctx.fillRect(0, 0, OUT, OUT)
    ctx.drawImage(img, b.x, b.y, b.width, b.height)
    canvas.toBlob(blob => {
      if (!blob) { setFailed(true); return }
      onDone(blob)
      close()
    }, "image/jpeg", 0.86)
  }

  return (
    <Sheet label="Place your photo" onClose={onClose}>
      {close => (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16, padding: "14px 24px 4px" }}>
          <p className="t-title" style={{ fontSize: 24 }}>place your photo</p>
          <div onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
            style={{ position: "relative", width: FRAME, height: FRAME, overflow: "hidden", borderRadius: 24, background: "var(--c-tint)", cursor: "grab", touchAction: "none", userSelect: "none" }}>
            <img src={src} alt="" draggable={false} onLoad={e => setImg(e.currentTarget)} onError={() => setFailed(true)}
              style={{ position: "absolute", left: "50%", top: "50%", width: drawn.width, height: drawn.height, maxWidth: "none", pointerEvents: "none", transform: `translate(calc(-50% + ${at.x}px), calc(-50% + ${at.y}px))` }} />
            <span aria-hidden="true" style={{ position: "absolute", inset: 0, borderRadius: "50%", boxShadow: "0 0 0 999px rgba(252, 251, 247, .62), inset 0 0 0 2px var(--c-paper)", pointerEvents: "none" }} />
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: 14, width: FRAME }}>
            <span className="t-label">zoom</span>
            <input type="range" min={1} max={MAX_ZOOM} step={0.02} value={zoom} onChange={e => { const z = Number(e.target.value); place(z, { x: at.x * (z / zoom), y: at.y * (z / zoom) }) }} style={{ flexGrow: 1, height: 44, accentColor: "var(--c-jade, var(--c-ink))" }} />
          </label>
          {failed && <p role="alert" style={{ fontSize: 14, fontWeight: 600 }}>Couldn’t read that photo. Try another one.</p>}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, width: "100%" }}>
            <button type="button" className="btn btn-secondary" style={{ padding: 0 }} onClick={close}>cancel</button>
            <button type="button" className="btn btn-primary" style={{ padding: 0 }} disabled={!img} onClick={() => use(close)}>use photo</button>
          </div>
        </div>
      )}
    </Sheet>
  )
}
