"use client"

import { useEffect, useRef, useState, type CSSProperties } from "react"
import { photoSources } from "./photo-src"

/**
 * A photo at the size it's shown, fading in over its tint. Falls back to the
 * original file if it can't be resized.
 */
export default function Photo({ src, alt, sizes, className = "", style, eager = false }: {
  src: string
  alt: string
  /** How wide it's shown, e.g. "130px". */
  sizes: string
  className?: string
  style?: CSSProperties
  /** At the top of the page: fetch it first. */
  eager?: boolean
}) {
  const ref = useRef<HTMLImageElement>(null)
  const [plain, setPlain] = useState(false)
  const [waiting, setWaiting] = useState(false)
  useEffect(() => {
    const img = ref.current
    if (!img) return
    // It may have loaded, or failed, before this page came alive.
    if (!img.complete) setWaiting(true)
    else if (img.naturalWidth === 0) setPlain(true)
  }, [src])
  return (
    <img ref={ref} {...(plain ? { src } : { ...photoSources(src), sizes })} alt={alt} style={style}
      className={`fade-photo ${className}`} data-waiting={waiting || undefined}
      loading={eager ? "eager" : "lazy"} decoding="async" {...(eager ? { fetchPriority: "high" as const } : {})}
      onLoad={() => setWaiting(false)} onError={() => { setWaiting(false); setPlain(true) }} />
  )
}
