"use client"

const TASTING_NOTES = ["silky", "nutty", "bright", "chocolatey", "fruity", "floral", "bold", "smooth", "syrupy", "clean"] as const

/** What it tasted of. Notes from before that aren't on the list any more can still be taken off. */
export function TastingNotes({ value, onChange }: { value: string[]; onChange: (tags: string[]) => void }) {
  const notes = [...TASTING_NOTES, ...value.filter(t => !(TASTING_NOTES as readonly string[]).includes(t))]
  return (
    <fieldset style={{ border: "none", display: "flex", flexDirection: "column", gap: 10 }}>
      <legend className="t-label" style={{ marginBottom: 10 }}>tasted like</legend>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {notes.map(t => (
          <button key={t} type="button" className="pill" aria-pressed={value.includes(t)} onClick={() => onChange(value.includes(t) ? value.filter(x => x !== t) : [...value, t])}>{t}</button>
        ))}
      </div>
    </fieldset>
  )
}
