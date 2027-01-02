"use client"

import { useState, type CSSProperties } from "react"
import Photo from "../feel/Photo"

/** The photos at the top of a review. More than one: swipe through them. */
export default function PhotoSwiper({ photos, alt, height, style }: { photos: string[]; alt: string; height: number; style?: CSSProperties }) {
  const [at, setAt] = useState(0)
  const sizes = "(max-width: 430px) 100vw, 430px"
  const fill: CSSProperties = { width: "100%", height, objectFit: "cover", display: "block", background: "var(--c-tint)" }
  if (photos.length === 1) return <Photo src={photos[0]!} alt={alt} eager sizes={sizes} style={{ ...fill, ...style }} />
  return (
    <div style={{ position: "relative", overflow: "hidden", ...style }}>
      <div role="group" aria-label="Photos" tabIndex={0} className="swipe" onScroll={e => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
        {photos.map((src, i) => <Photo key={src} src={src} alt={`${alt}, photo ${i + 1} of ${photos.length}`} eager={i === 0} sizes={sizes} style={{ ...fill, flex: "none", scrollSnapAlign: "start" }} />)}
      </div>
      <div aria-hidden="true" style={{ position: "absolute", left: 0, right: 0, bottom: 16, display: "flex", justifyContent: "center", gap: 6, pointerEvents: "none" }}>
        {photos.map((src, i) => <i key={src} style={{ width: 7, height: 7, borderRadius: 4, background: "#fff", opacity: i === at ? 1 : 0.5, boxShadow: "0 0 4px rgba(0,0,0,.4)", transition: "opacity .2s" }} />)}
      </div>
    </div>
  )
}
