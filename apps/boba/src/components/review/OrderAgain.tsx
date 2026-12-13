"use client"

import { formatScore } from "@/lib/boba"
import { orderLine, type OrderSuggestion } from "@/lib/orders"

/**
 * A row of one-tap orders under "what": tap one and the drink, sugar, ice and
 * toppings are filled in. The score is never filled — every cup gets judged
 * fresh.
 */
export default function OrderAgain<P extends { name: string }>({ heading, suggestions, isChosen, onPick }: {
  heading: string
  suggestions: OrderSuggestion<P>[]
  /** True while the form holds exactly this order. */
  isChosen: (s: OrderSuggestion<P>) => boolean
  onPick: (s: OrderSuggestion<P>) => void
}) {
  if (suggestions.length === 0) return null
  return (
    <div role="group" aria-label={heading} style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }}>
      <span className="t-hand" style={{ fontSize: 21, color: "var(--c-jade-dark)" }}>{heading}</span>
      <div style={{ display: "flex", gap: 8, overflowX: "auto", margin: "0 -24px", padding: "0 24px 2px", scrollSnapType: "x proximity" }}>
        {suggestions.map(s => {
          const pressed = isChosen(s)
          const details = orderLine(s)
          const whereName = s.where === "home" ? "made at home" : s.where?.name
          const source = s.source === "here"
            ? `${s.count} ${s.count === 1 ? "sip" : "sips"} here · ${formatScore(s.score)}`
            : whereName ? `${whereName} · you gave it ${formatScore(s.score)}` : `yours · ${formatScore(s.score)}`
          return (
            <button key={s.key} type="button" aria-pressed={pressed} onClick={() => onPick(s)}
              style={{
                flexShrink: 0, width: 176, minHeight: 88, padding: "10px 14px", borderRadius: 18, textAlign: "left", cursor: "pointer",
                display: "flex", flexDirection: "column", gap: 3, scrollSnapAlign: "start",
                background: pressed ? "var(--c-jade-soft)" : "var(--c-paper)",
                border: `1px solid ${pressed ? "var(--c-jade)" : "var(--c-rule)"}`,
                color: "var(--c-ink)",
              }}>
              <span className="t-title clamp-2" style={{ fontSize: 18 }}>{s.drink}</span>
              <span style={{ fontSize: 12, color: pressed ? "var(--c-jade-dark)" : "var(--c-mid)", lineHeight: 1.35 }}>
                {details || "just the drink"}
              </span>
              <span style={{ marginTop: "auto", fontSize: 11, color: "var(--c-subtle)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {source}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
