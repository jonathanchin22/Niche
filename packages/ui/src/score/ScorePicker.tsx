"use client"

import { VERDICTS, composeScore, presetFor, splitScore, verdictFor } from "./score"

const NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const

/**
 * Scoring a drink in two taps: how it was (loved it / it was fine / not for
 * me), which presets a score, then the exact number: tap 1–10, and ½ to add a half.
 * Uses the app's `.pill` buttons and colours.
 */
export default function ScorePicker({ value, onChange, idPrefix = "score" }: {
  value: number | null
  onChange: (score: number) => void
  idPrefix?: string
}) {
  const verdict = value == null ? null : verdictFor(value)
  const { whole, half } = value == null ? { whole: null, half: false } : splitScore(value)

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div role="group" aria-labelledby={`${idPrefix}-label`} style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
        {VERDICTS.map(v => (
          <button key={v.key} type="button" className="pill" aria-pressed={verdict === v.key}
            onClick={() => onChange(presetFor(v.key))} style={{ justifyContent: "center", minHeight: 44 }}>
            {v.label}
          </button>
        ))}
      </div>
      {value != null && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div role="group" aria-label="Exact score" style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 6 }}>
            {NUMBERS.map(n => (
              <button key={n} type="button" className="pill" aria-pressed={whole === n} aria-label={`${n} out of 10`}
                onClick={() => onChange(composeScore(n, false))} style={{ justifyContent: "center", minHeight: 40, fontVariantNumeric: "tabular-nums" }}>
                {n}
              </button>
            ))}
          </div>
          <button type="button" className="pill" aria-pressed={half} disabled={whole === 10}
            onClick={() => onChange(composeScore(whole ?? 1, !half))} style={{ alignSelf: "flex-start", minHeight: 36, opacity: whole === 10 ? 0.4 : 1 }}>
            + ½
          </button>
        </div>
      )}
    </div>
  )
}
