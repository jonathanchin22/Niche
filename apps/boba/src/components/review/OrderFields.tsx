"use client"

import { ICE_LEVELS, SUGAR_LEVELS, iceLabel } from "@/lib/boba"
import type { Order } from "@/lib/order"
import ToppingPicker from "./ToppingPicker"

const TASTING_NOTES = ["creamy", "chewy", "fruity", "floral", "rich", "light", "not too sweet", "refreshing"] as const

/** What it tasted of. Notes from before that aren't on the list any more can still be taken off. */
export function TastingNotes({ value, onChange }: { value: string[]; onChange: (tags: string[]) => void }) {
  const notes = [...TASTING_NOTES, ...value.filter(t => !(TASTING_NOTES as readonly string[]).includes(t))]
  return (
    <fieldset style={{ border: "none", display: "flex", flexDirection: "column", gap: 10 }}>
      <legend className="t-label" style={{ marginBottom: 10 }}>tasted</legend>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {notes.map(t => (
          <button key={t} type="button" className="pill" aria-pressed={value.includes(t)} onClick={() => onChange(value.includes(t) ? value.filter(x => x !== t) : [...value, t])}>{t}</button>
        ))}
      </div>
    </fieldset>
  )
}

/** Sugar, ice, toppings and tasting notes: the same fields when you log a drink and when you edit it. */
export default function OrderFields({ value, shopName, shopToppings, onChange }: {
  value: Order
  shopName: string | null
  shopToppings: string[]
  onChange: (fields: Partial<Order>) => void
}) {
  return (
    <>
      <fieldset style={{ border: "none", display: "flex", flexDirection: "column", gap: 10 }}>
        <legend className="t-label" style={{ marginBottom: 10 }}>sugar</legend>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: 6 }}>
          {SUGAR_LEVELS.map(s => (
            <button key={s} type="button" className="pill" aria-pressed={value.sugar === s} onClick={() => onChange({ sugar: value.sugar === s ? null : s })}
              style={{ justifyContent: "center", padding: 0 }}>{s}%</button>
          ))}
        </div>
      </fieldset>

      <fieldset style={{ border: "none", display: "flex", flexDirection: "column", gap: 10 }}>
        <legend className="t-label" style={{ marginBottom: 10 }}>ice</legend>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {ICE_LEVELS.map(i => (
            <button key={i} type="button" className="pill" aria-pressed={value.ice === i} onClick={() => onChange({ ice: value.ice === i ? null : i })}>{iceLabel(i)}</button>
          ))}
        </div>
      </fieldset>

      <ToppingPicker shopName={shopName} shopToppings={shopToppings} value={value.toppings} onChange={toppings => onChange({ toppings })} />

      <TastingNotes value={value.tags} onChange={tags => onChange({ tags })} />
    </>
  )
}
