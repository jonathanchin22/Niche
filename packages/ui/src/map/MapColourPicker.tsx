"use client"

import { useState } from "react"
import { paletteShades, type MapPalette, type MapPalettes } from "./palettes"

/** A tiny corner of a map in one palette. */
function Swatch({ palette, pin }: { palette: MapPalette; pin: string }) {
  const c = paletteShades(palette)
  return (
    <svg viewBox="0 0 96 72" width="100%" aria-hidden="true" style={{ display: "block", borderRadius: 14 }}>
      <rect width="96" height="72" fill={c.landuse} />
      <path d="M0 0 H34 L22 30 L0 38 Z" fill={c.town} />
      <path d="M44 72 L50 50 Q66 38 80 48 L96 44 V72 Z" fill={c.park} />
      <path d="M62 72 Q66 58 80 62 L96 60 V72 Z" fill={c.water} />
      <g fill="none" strokeLinecap="round">
        <path d="M-4 52 L62 -4 M20 76 L70 30 L100 18 M30 -4 L56 34" stroke={c.roadMajor} strokeWidth="3.4" />
        <path d="M-4 20 Q40 26 52 44 T100 40" stroke={c.highway} strokeWidth="3.4" />
      </g>
      <circle cx="68" cy="20" r="9" fill={pin} stroke={c.halo} strokeWidth="1.5" />
      <circle cx="26" cy="54" r="4.5" fill={pin} />
    </svg>
  )
}

/** Picks the colour of your map. Changes straight away; there's nothing to save. */
export default function MapColourPicker({ palettes, value, onChange, pin }: {
  palettes: MapPalettes
  value: string
  onChange: (id: string) => boolean
  /** The app's pin colour, to show how it sits on each. */
  pin: string
}) {
  const [failed, setFailed] = useState(false)
  return (
    <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
      <legend className="sr-only">Map colour</legend>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "14px 12px", alignItems: "start" }}>
        {palettes.map(p => {
          const picked = p.id === value
          return (
            <button key={p.id} type="button" aria-pressed={picked} onClick={() => setFailed(!onChange(p.id))}
              style={{ padding: 0, border: 0, background: "none", cursor: "pointer", color: "var(--c-ink)", font: "inherit", textAlign: "center" }}>
              <span style={{ display: "block", padding: 3, borderRadius: 19, border: `2px solid ${picked ? "var(--c-ink)" : "transparent"}` }}>
                <Swatch palette={p} pin={pin} />
              </span>
              <span style={{ display: "block", paddingTop: 5, fontSize: 14, lineHeight: 1.25, fontWeight: picked ? 600 : 400 }}>{p.name}</span>
            </button>
          )
        })}
      </div>
      {failed && <p role="alert" className="t-meta" style={{ paddingTop: 12 }}>This browser isn’t letting us remember your choice (private mode?).</p>}
    </fieldset>
  )
}
