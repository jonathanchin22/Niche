"use client"

import { useState } from "react"
import { COMMON_TOPPINGS, MAX_TOPPING_LENGTH, NO_TOPPING, toToppings } from "@/lib/toppings"

/**
 * Toppings logged at this shop come first. The generic list is only a fallback,
 * and is labelled as such so it doesn't read as the shop's menu.
 */
export default function ToppingPicker({ shopName, shopToppings, value, onChange }: {
  shopName: string | null
  shopToppings: string[]
  value: string[]
  onChange: (toppings: string[]) => void
}) {
  const [showCommon, setShowCommon] = useState(false)
  const [custom, setCustom] = useState("")

  const hasShopMenu = shopToppings.length > 0
  const commonVisible = !hasShopMenu || showCommon
  const common = COMMON_TOPPINGS.filter(t => !shopToppings.includes(t))
  const listed = [...shopToppings, ...(commonVisible ? common : []), NO_TOPPING]
  const extra = value.filter(t => !listed.includes(t))

  const add = (toppings: string[]) => {
    if (toppings.includes(NO_TOPPING)) { onChange([NO_TOPPING]); return }
    onChange([...new Set([...value.filter(t => t !== NO_TOPPING), ...toppings])])
  }
  const toggle = (t: string) => value.includes(t) ? onChange(value.filter(v => v !== t)) : add([t])
  const addCustom = () => {
    const toppings = toToppings(custom)
    if (toppings.length > 0) add(toppings)
    setCustom("")
  }

  const pills = (toppings: readonly string[]) => (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      {toppings.map(t => (
        <button key={t} type="button" className="pill" aria-pressed={value.includes(t)} onClick={() => toggle(t)}>{t}</button>
      ))}
    </div>
  )

  return (
    <fieldset style={{ border: "none", display: "flex", flexDirection: "column", gap: 10 }}>
      <legend className="t-label" style={{ marginBottom: 10 }}>toppings</legend>
      {hasShopMenu && (
        <>
          <span className="t-meta" style={{ fontSize: 13 }}>logged at {shopName ?? "this shop"}</span>
          {pills(shopToppings)}
        </>
      )}
      {commonVisible && (
        <>
          <span className="t-meta" style={{ fontSize: 13 }}>common toppings{shopName ? " · may not be on this menu" : ""}</span>
          {pills(common)}
        </>
      )}
      {pills([...extra, NO_TOPPING])}
      {hasShopMenu && !showCommon && (
        <button type="button" onClick={() => setShowCommon(true)} className="t-meta" style={{ alignSelf: "flex-start", minHeight: 44, padding: 0, background: "none", border: "none", cursor: "pointer", fontSize: 13, textDecoration: "underline", textUnderlineOffset: 3 }}>
          show common toppings
        </button>
      )}
      <div style={{ display: "flex", gap: 8 }}>
        <label className="sr-only" htmlFor="topping">Add your own topping</label>
        <input id="topping" className="field" value={custom} maxLength={MAX_TOPPING_LENGTH} autoComplete="off" placeholder="add your own"
          onChange={e => setCustom(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addCustom() } }} />
        <button type="button" className="pill" disabled={!custom.trim()} onClick={addCustom}>add</button>
      </div>
    </fieldset>
  )
}
