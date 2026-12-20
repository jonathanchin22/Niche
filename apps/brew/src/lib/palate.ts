// ─── Palate ───────────────────────────────────────────────────────────────────
// Reads someone's taste from the cups they've logged: the notes they reach
// for, the drink and café they score highest, and how they use the 0–10
// scale. Pure functions over review rows, so it's cheap to test and to run
// on the server. No new data is stored.

import { HOME_PLACE_ID } from "./home.ts"

/** The parts of a logged cup the palate reads (a subset of the brew Cup). */
export interface PalateCup {
  id: string
  user_id: string
  place_id: string
  score: number | string
  category: string | null
  item_name: string | null
  tags: string[] | null
  created_at: string
  place?: { id: string; name: string; google_place_id?: string | null } | null
}

export interface NoteStat {
  note: string
  count: number
  /** Share of all cups carrying this note, 0–1. */
  share: number
  avg: number
  /** How much higher (or lower) than their overall average they score cups with this note. */
  lift: number
}

export interface DrinkStat {
  drink: string
  count: number
  avg: number
}

export interface CafeStat {
  id: string
  name: string
  count: number
  avg: number
}

export interface Palate {
  cups: number
  /** Enough cups to say something honest. */
  ready: boolean
  /** Cups still needed before the palate is ready. */
  toReady: number
  /** One line, e.g. "Bright and fruity — happiest with a pour over, ideally from Sightglass." */
  summary: string | null
  /** Tasting notes, most-tagged first. */
  notes: NoteStat[]
  /** The note that lifts their score most (needs 2+ cups and a real lift). */
  standout: NoteStat | null
  /** Drinks, best-scored first. */
  drinks: DrinkStat[]
  /** Their drink: best average among drinks with 2+ cups, else the most logged. */
  drink: DrinkStat | null
  /** Cafés (not home), best first. */
  cafes: CafeStat[]
  scale: { avg: number; low: number; high: number; style: "generous" | "tough" | "even" }
  /** Home brews against café cups, when they log both. */
  home: { homeAvg: number; cafeAvg: number; homeCups: number } | null
  /** Cups with at least one tasting note, 0–1. Drives the "tag what you taste" nudge. */
  taggedShare: number
}

export const PALATE_MIN_CUPS = 3

const isHome = (c: PalateCup) => c.place?.google_place_id === HOME_PLACE_ID
const num = (s: number | string) => {
  const n = Number(s)
  return Number.isFinite(n) ? n : 0
}
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
const round1 = (n: number) => Math.round(n * 10) / 10

/** The value at fraction p (0–1) of a sorted list, interpolated. */
function quantile(sorted: number[], p: number) {
  if (sorted.length === 0) return 0
  const i = (sorted.length - 1) * p
  const lo = Math.floor(i)
  const hi = Math.ceil(i)
  const a = sorted[lo] ?? 0
  const b = sorted[hi] ?? a
  return a + (b - a) * (i - lo)
}

function normalizeNote(tag: string) {
  return tag.trim().toLowerCase()
}

/** "a pour over", "an espresso". */
export function withArticle(noun: string) {
  return /^[aeiou]/i.test(noun) ? `an ${noun}` : `a ${noun}`
}

function joinWords(words: string[]) {
  if (words.length <= 1) return words[0] ?? ""
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`
}

function capitalize(s: string) {
  return s ? s[0]!.toUpperCase() + s.slice(1) : s
}

export function readPalate(cups: PalateCup[]): Palate {
  const scores = cups.map(c => num(c.score))
  const avg = mean(scores)
  const sorted = [...scores].sort((a, b) => a - b)
  // The middle half once there's enough to have a middle; the full range before that.
  const wide = sorted.length < 4
  const low = round1(wide ? (sorted[0] ?? 0) : quantile(sorted, 0.25))
  const high = round1(wide ? (sorted[sorted.length - 1] ?? 0) : quantile(sorted, 0.75))
  const style = avg >= 8.3 ? "generous" : avg <= 6.5 ? "tough" : "even"

  // Notes
  const byNote = new Map<string, number[]>()
  let tagged = 0
  for (const c of cups) {
    const notes = new Set((c.tags ?? []).map(normalizeNote).filter(Boolean))
    if (notes.size > 0) tagged++
    for (const n of notes) byNote.set(n, [...(byNote.get(n) ?? []), num(c.score)])
  }
  const notes: NoteStat[] = [...byNote.entries()]
    .map(([note, s]) => ({ note, count: s.length, share: s.length / Math.max(1, cups.length), avg: mean(s), lift: mean(s) - avg }))
    .sort((a, b) => b.count - a.count || b.avg - a.avg || a.note.localeCompare(b.note))
  const standout = [...notes]
    .filter(n => n.count >= 2 && n.lift >= 0.3)
    .sort((a, b) => b.lift - a.lift || b.count - a.count)[0] ?? null

  // Drinks
  const byDrink = new Map<string, number[]>()
  for (const c of cups) {
    const d = c.category?.trim().toLowerCase()
    if (d) byDrink.set(d, [...(byDrink.get(d) ?? []), num(c.score)])
  }
  const drinks: DrinkStat[] = [...byDrink.entries()]
    .map(([drink, s]) => ({ drink, count: s.length, avg: mean(s) }))
    .sort((a, b) => b.avg - a.avg || b.count - a.count || a.drink.localeCompare(b.drink))
  const drink = drinks.find(d => d.count >= 2)
    ?? [...drinks].sort((a, b) => b.count - a.count || b.avg - a.avg)[0]
    ?? null

  // Cafés
  const byCafe = new Map<string, { name: string; s: number[] }>()
  for (const c of cups) {
    if (!c.place || isHome(c)) continue
    const entry = byCafe.get(c.place_id) ?? { name: c.place.name, s: [] }
    entry.s.push(num(c.score))
    byCafe.set(c.place_id, entry)
  }
  const cafes: CafeStat[] = [...byCafe.entries()]
    .map(([id, { name, s }]) => ({ id, name, count: s.length, avg: mean(s) }))
    // A café you keep going back to beats a one-off high score.
    .sort((a, b) => Number(b.count >= 2) - Number(a.count >= 2) || b.avg - a.avg || b.count - a.count)

  // Home vs café
  const homeScores = cups.filter(isHome).map(c => num(c.score))
  const cafeScores = cups.filter(c => !isHome(c)).map(c => num(c.score))
  const home = homeScores.length > 0 && cafeScores.length > 0
    ? { homeAvg: mean(homeScores), cafeAvg: mean(cafeScores), homeCups: homeScores.length }
    : null

  const ready = cups.length >= PALATE_MIN_CUPS
  const topNotes = notes.filter(n => n.count >= 2 || cups.length < 6).slice(0, 2).map(n => n.note)
  const bestCafe = cafes[0] && (cafes[0].count >= 2 || cafes.length === 1) ? cafes[0] : null

  return {
    cups: cups.length,
    ready,
    toReady: Math.max(0, PALATE_MIN_CUPS - cups.length),
    summary: ready ? summarize(topNotes, drink?.drink ?? null, bestCafe?.name ?? null) : null,
    notes,
    standout,
    drinks,
    drink,
    cafes,
    scale: { avg, low, high, style },
    home,
    taggedShare: cups.length ? tagged / cups.length : 0,
  }
}

function summarize(notes: string[], drink: string | null, cafe: string | null) {
  const parts: string[] = []
  if (notes.length) parts.push(capitalize(joinWords(notes)))
  if (drink) parts.push(`${parts.length ? "happiest" : "Happiest"} with ${withArticle(drink)}`)
  if (!parts.length) return null
  return `${parts.join(" — ")}${cafe ? `, ideally from ${cafe}` : ""}.`
}

// ─── From friends ─────────────────────────────────────────────────────────────

export interface Suggestion<C extends PalateCup> {
  cup: C
  /** Why it's here, e.g. "fruity, like your best cups". */
  reason: string
}

/**
 * Friends' best cups that match this palate, at cafés the person hasn't
 * logged yet. A match is one of their top notes or their drink; strongest
 * matches and highest scores first, one per café.
 */
export function suggestFromFriends<C extends PalateCup>(
  palate: Palate,
  friendCups: C[],
  { triedPlaceIds, limit = 3, minScore = 8 }: { triedPlaceIds: Iterable<string>; limit?: number; minScore?: number },
): Suggestion<C>[] {
  if (!palate.ready) return []
  const tried = new Set(triedPlaceIds)
  const loved = new Set([
    ...(palate.standout ? [palate.standout.note] : []),
    ...palate.notes.filter(n => n.lift >= 0 && n.count >= 2).slice(0, 3).map(n => n.note),
  ])
  const drink = palate.drink?.drink ?? null

  const scored = friendCups
    .filter(c => num(c.score) >= minScore && c.place && !isHome(c) && !tried.has(c.place_id))
    .map(c => {
      const shared = (c.tags ?? []).map(normalizeNote).filter(n => loved.has(n))
      const sameDrink = !!drink && c.category?.trim().toLowerCase() === drink
      const strength = shared.length + (sameDrink ? 1 : 0)
      const reason = shared.length
        ? `${joinWords(shared.slice(0, 2))}, like your best cups`
        : sameDrink ? `${withArticle(drink!)}, your drink` : ""
      return { cup: c, reason, strength }
    })
    .filter(s => s.strength > 0)
    .sort((a, b) => b.strength - a.strength || num(b.cup.score) - num(a.cup.score) || b.cup.created_at.localeCompare(a.cup.created_at))

  const seen = new Set<string>()
  const out: Suggestion<C>[] = []
  for (const s of scored) {
    if (seen.has(s.cup.place_id)) continue
    seen.add(s.cup.place_id)
    out.push({ cup: s.cup, reason: s.reason })
    if (out.length >= limit) break
  }
  return out
}
