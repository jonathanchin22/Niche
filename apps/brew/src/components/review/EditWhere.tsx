"use client"

import { useState } from "react"
import { HOME_PLACE, isHomePlace } from "@/lib/brew"
import PlacePicker, { type PickedPlace } from "./PlacePicker"

/** Where you had it, on a review you're editing. Empty while you're choosing another café. */
export default function EditWhere({ original, place, onChange }: { original: PickedPlace | null; place: PickedPlace | null; onChange: (place: PickedPlace | null) => void }) {
  const [choosing, setChoosing] = useState(!original)
  const [query, setQuery] = useState("")
  const pick = (p: PickedPlace) => { setQuery(p.name); onChange(p) }
  const link = { minHeight: 44, padding: 0, background: "none", border: "none", color: "var(--c-mid)", fontSize: 14, textDecoration: "underline", textUnderlineOffset: 3, cursor: "pointer" } as const
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <label htmlFor="edit-where" className="t-label">where</label>
      {!choosing ? (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, borderBottom: "1px solid var(--c-rule)" }}>
          <span style={{ fontSize: 17, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{isHomePlace(place) ? "at home" : place?.name}</span>
          <button id="edit-where" type="button" aria-label="Change where" style={link} onClick={() => { setChoosing(true); setQuery(""); onChange(null) }}>change</button>
        </div>
      ) : (
        <>
          <PlacePicker id="edit-where" detect={false} query={query} place={place} onPick={pick}
            onQueryChange={q => { setQuery(q); if (place && q !== place.name) onChange(null) }} />
          <div style={{ display: "flex", gap: 18 }}>
            {!isHomePlace(original) && <button type="button" style={link} onClick={() => { onChange(HOME_PLACE); setChoosing(false) }}>at home</button>}
            {original && <button type="button" style={link} onClick={() => { onChange(original); setChoosing(false) }}>keep {isHomePlace(original) ? "at home" : original.name}</button>}
          </div>
        </>
      )}
    </div>
  )
}
