/** How it was, before the number: each verdict presets a score you can then adjust. */
export const VERDICTS = [
  { key: "loved", label: "loved it", preset: 8.5, from: 7.5 },
  { key: "fine", label: "it was fine", preset: 6.5, from: 5 },
  { key: "not", label: "not for me", preset: 4, from: 0 },
] as const

export type Verdict = (typeof VERDICTS)[number]["key"]

/** The verdict a score falls under. */
export function verdictFor(score: number): Verdict {
  return (VERDICTS.find(v => score >= v.from) ?? VERDICTS[VERDICTS.length - 1]!).key
}

/** The preset score for a verdict. */
export function presetFor(verdict: Verdict): number {
  return VERDICTS.find(v => v.key === verdict)!.preset
}

/** A whole number 1–10 plus an optional half (10 has none). */
export function composeScore(whole: number, half: boolean): number {
  const w = Math.min(10, Math.max(1, Math.round(whole)))
  return w === 10 ? 10 : half ? w + 0.5 : w
}

/** The other way: 8.5 → { whole: 8, half: true }. */
export function splitScore(score: number): { whole: number; half: boolean } {
  const whole = Math.min(10, Math.max(1, Math.floor(score)))
  return { whole, half: whole < 10 && score - whole >= 0.5 }
}
