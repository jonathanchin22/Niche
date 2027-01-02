// ─── Your palate ──────────────────────────────────────────────────────────────
// Reads someone's taste from what they've already logged: the tasting notes on
// their best cups, the drinks they keep coming back to, where they drink best
// and how they score. Pure and synchronous, so the profile line and the palate
// page agree, and it can be checked without a database.

/** The least a palate needs before we say anything about it. */
export const PALATE_MIN_CUPS = 3

/** Read from the latest this-many cups, so it follows how taste changes (and matches the profile, which loads the same 60). */
export const PALATE_WINDOW = 60

/** What palate reading needs from a cup (a subset of `Cup`). */
export interface PalateCup {
  id: string
  user_id?: string
  place_id: string
  score: number | string
  personal_rank?: number | null
  category?: string | null
  item_name?: string | null
  tags?: string[] | null
  image_urls?: string[] | null
  created_at?: string
  place?: { id: string; name: string; city?: string | null; google_place_id?: string | null } | null
}

export interface NoteRead { note: string; count: number; avg: number }
export interface StyleRead { style: string; count: number; avg: number }
export interface PlaceRead { id: string; name: string; count: number; avg: number }

export interface Palate<C extends PalateCup = PalateCup> {
  cups: number
  /** Enough cups to read a palate from. */
  ready: boolean
  /** Cups still needed before it's ready. */
  toGo: number
  /** The short description: "bright, fruity pour overs". Null until ready. */
  headline: string | null
  /** Notes found on their better-than-usual cups, strongest first (max 3). */
  loves: NoteRead[]
  /** Notes that keep turning up on cups they rate below their usual (max 2). */
  misses: NoteRead[]
  /** Every note they've used, most used first. */
  notes: NoteRead[]
  /** Share of cups that carry at least one tasting note (0–1). */
  noteCoverage: number
  /** Drinks by how often they order them. */
  styles: StyleRead[]
  /** The style they rate highest, with at least two cups of it. */
  bestStyle: StyleRead | null
  /** The café they rate highest, with at least two cups there. */
  bestPlace: PlaceRead | null
  home: { count: number; avg: number } | null
  out: { count: number; avg: number } | null
  /** How they score. */
  scoring: { avg: number; low: number; high: number; kind: "generous" | "measured" | "tough" } | null
  /** Their number one, by their own ranking. */
  top: C | null
}

const HOME_IDS = new Set(["brew_home"])
const isHome = (cup: PalateCup) => HOME_IDS.has(cup.place?.google_place_id ?? "")
const avgOf = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
const round1 = (n: number) => Math.round(n * 10) / 10

/** Same order as `byPersonalRank` in @niche/database: their ranking (unranked cups sit at their score), then score. */
function byRank(a: PalateCup, b: PalateCup) {
  return Number(b.personal_rank ?? b.score) - Number(a.personal_rank ?? a.score) || Number(b.score) - Number(a.score)
}

function group<T>(items: T[], key: (t: T) => string | null | undefined) {
  const map = new Map<string, T[]>()
  for (const item of items) {
    const k = key(item)
    if (!k) continue
    const list = map.get(k) ?? []
    list.push(item)
    map.set(k, list)
  }
  return map
}

const PLURALS: Record<string, string> = {
  "flat white": "flat whites", "pour over": "pour overs", "cold brew": "cold brews", cortado: "cortados",
  cappuccino: "cappuccinos", latte: "lattes", espresso: "espressos", americano: "americanos",
  macchiato: "macchiatos", mocha: "mochas", aeropress: "aeropress cups", filter: "filter coffees",
  matcha: "matchas", gibraltar: "gibraltars",
}

export function pluralStyle(style: string) {
  return PLURALS[style] ?? `${style}s`
}

/** "bright, fruity pour overs" · "bright pour overs" · "pour overs, mostly" · "bright, fruity cups". */
export function palateHeadline(loves: string[], style: string | null) {
  const notes = loves.slice(0, 2).join(", ")
  if (notes && style) return `${notes} ${pluralStyle(style)}`
  if (notes) return `${notes} cups`
  if (style) return `${pluralStyle(style)}, mostly`
  return null
}

export function readPalate<C extends PalateCup>(input: C[]): Palate<C> {
  const cups = input.filter(c => Number.isFinite(Number(c.score)))
  const n = cups.length
  const ready = n >= PALATE_MIN_CUPS
  const scores = cups.map(c => Number(c.score))
  const mean = n ? avgOf(scores) : 0

  // Notes: how often each appears, and what those cups score on average.
  const byNote = new Map<string, number[]>()
  for (const c of cups) {
    for (const t of new Set((c.tags ?? []).map(t => t.trim().toLowerCase()).filter(Boolean))) {
      byNote.set(t, [...(byNote.get(t) ?? []), Number(c.score)])
    }
  }
  const notes: NoteRead[] = [...byNote.entries()]
    .map(([note, s]) => ({ note, count: s.length, avg: round1(avgOf(s)) }))
    .sort((a, b) => b.count - a.count || b.avg - a.avg || a.note.localeCompare(b.note))

  // Loves: notes on cups they rated at or above their own average, most
  // frequent first. With few cups a single tag counts; later it takes two.
  const upper = cups.filter(c => Number(c.score) >= mean)
  const upperCounts = new Map<string, number>()
  for (const c of upper) for (const t of new Set((c.tags ?? []).map(t => t.trim().toLowerCase()).filter(Boolean))) upperCounts.set(t, (upperCounts.get(t) ?? 0) + 1)
  const needed = n >= 8 ? 2 : 1
  const loves = notes
    .filter(nr => (upperCounts.get(nr.note) ?? 0) >= needed && nr.avg >= mean - 0.25)
    .sort((a, b) => (upperCounts.get(b.note) ?? 0) - (upperCounts.get(a.note) ?? 0) || b.avg - a.avg || a.note.localeCompare(b.note))
    .slice(0, 3)
  const loved = new Set(loves.map(l => l.note))
  const misses = notes
    .filter(nr => !loved.has(nr.note) && nr.count >= 2 && nr.avg <= mean - 0.75)
    .sort((a, b) => a.avg - b.avg)
    .slice(0, 2)

  const styles: StyleRead[] = [...group(cups, c => c.category?.trim().toLowerCase()).entries()]
    .map(([style, cs]) => ({ style, count: cs.length, avg: round1(avgOf(cs.map(c => Number(c.score)))) }))
    .sort((a, b) => b.count - a.count || b.avg - a.avg || a.style.localeCompare(b.style))
  const bestStyle = [...styles].filter(s => s.count >= 2).sort((a, b) => b.avg - a.avg || b.count - a.count)[0] ?? null

  const places: PlaceRead[] = [...group(cups.filter(c => c.place && !isHome(c)), c => c.place_id).entries()]
    .map(([id, cs]) => ({ id, name: cs[0]!.place!.name, count: cs.length, avg: round1(avgOf(cs.map(c => Number(c.score)))) }))
  const bestPlace = places.filter(p => p.count >= 2).sort((a, b) => b.avg - a.avg || b.count - a.count)[0] ?? null

  const homeCups = cups.filter(isHome)
  const outCups = cups.filter(c => !isHome(c))
  const split = (cs: C[]) => cs.length ? { count: cs.length, avg: round1(avgOf(cs.map(c => Number(c.score)))) } : null

  const scoring = n
    ? { avg: round1(mean), low: Math.min(...scores), high: Math.max(...scores), kind: (mean >= 8 ? "generous" : mean >= 6.5 ? "measured" : "tough") as "generous" | "measured" | "tough" }
    : null

  return {
    cups: n,
    ready,
    toGo: Math.max(0, PALATE_MIN_CUPS - n),
    headline: ready ? palateHeadline(loves.map(l => l.note), styles[0]?.style ?? null) : null,
    loves,
    misses,
    notes,
    noteCoverage: n ? cups.filter(c => (c.tags ?? []).length > 0).length / n : 0,
    styles,
    bestStyle,
    bestPlace,
    home: split(homeCups),
    out: split(outCups),
    scoring,
    top: [...cups].sort(byRank)[0] ?? null,
  }
}

export interface Suggestion<C extends PalateCup> {
  cup: C
  /** The notes it shares with what they love. */
  shared: string[]
}

/**
 * "You'd probably love…": well-rated cups by other people that share notes
 * with this palate, one per café, favouring cafés they haven't been to.
 */
export function suggestForPalate<C extends PalateCup>(palate: Palate, candidates: C[], { userId, visited }: { userId: string; visited: Set<string> }, limit = 3): Suggestion<C>[] {
  const loved = palate.loves.map(l => l.note)
  if (!palate.ready || loved.length === 0) return []
  const scored = candidates
    .filter(c => c.user_id !== userId && Number(c.score) >= 7.5 && !isHome(c))
    .map(cup => ({ cup, shared: loved.filter(l => (cup.tags ?? []).map(t => t.toLowerCase()).includes(l)) }))
    .filter(s => s.shared.length > 0)
    .sort((a, b) =>
      Number(visited.has(a.cup.place_id)) - Number(visited.has(b.cup.place_id)) ||
      b.shared.length - a.shared.length ||
      Number(b.cup.score) - Number(a.cup.score))
  const seen = new Set<string>()
  const out: Suggestion<C>[] = []
  for (const s of scored) {
    if (seen.has(s.cup.place_id)) continue
    seen.add(s.cup.place_id)
    out.push(s)
    if (out.length >= limit) break
  }
  return out
}

/** Notes two palates both love, for "you both love…" on a friend's palate. */
export function sharedLoves(a: Palate, b: Palate) {
  if (!a.ready || !b.ready) return []
  const theirs = new Set(b.loves.map(l => l.note))
  return a.loves.map(l => l.note).filter(n => theirs.has(n))
}
