// Your sweet spot: how someone actually takes their boba, read from their sips.
//
// Pure functions only (no React, no Supabase, no path aliases) so the unit
// tests run with plain `node --test`. Everything here is a read of what the
// person logged; nothing is invented when the data isn't there.

/** Fewer sips than this and any "sweet spot" would be noise. */
export const SWEET_SPOT_MIN_SIPS = 3
/** A level, topping or drink needs this many sips before we compare it. */
const MIN_SAMPLE = 2
/** How much higher than your average something must score to count as a lift. */
const LIFT = 0.3
/** How much lower before we suggest skipping it. */
const DRAG = -0.5
/** A friend's sip has to be this good (out of 10) to be worth suggesting. */
const FRIEND_PICK_MIN = 8

export const SUGAR_STEPS = [0, 25, 50, 75, 100] as const
export const ICE_STEPS = ["no ice", "less", "regular", "extra"] as const
export type SugarStep = (typeof SUGAR_STEPS)[number]
export type IceStep = (typeof ICE_STEPS)[number]

/** Where the boba home-made place lives (mirrors HOME_PLACE_ID in boba.ts). */
const HOME_PLACE_ID = "boba_home"

export interface SweetSpotPerson {
  id: string
  username: string
  display_name: string
  avatar_url?: string | null
}

/** The fields of a logged sip this reads (a subset of the app's Cup). */
export interface SweetSpotCup {
  id: string
  user_id: string
  place_id: string
  score: number | string
  category?: string | null
  item_name?: string | null
  toppings?: string[] | null
  taste_attributes?: { sugar_level?: number | string | null; ice_level?: string | null; drink_type?: string | null } | null
  place?: { id: string; name: string; google_place_id?: string | null } | null
  user?: SweetSpotPerson | null
  created_at: string
}

export interface Bucket<K> {
  key: K
  count: number
  /** Average score of the sips in this bucket (0 when count is 0). */
  avg: number
  /** avg minus the average of every sip that recorded this attribute. */
  lift: number
}

export interface SweetSpot {
  sips: number
  ready: boolean
  /** Sips still needed before the read is ready. */
  toReady: number
  avg: number
  sugar: {
    /** One entry per step, 0% → 100%, including steps never ordered. */
    steps: Bucket<SugarStep>[]
    /** How many sips recorded a sugar level. */
    recorded: number
    /** What they order most. */
    usual: SugarStep | null
    /** The step that scores best (needs MIN_SAMPLE sips and a real lift), if any. */
    best: SugarStep | null
    /** An untried step right next to the sweet spot, worth trying next. */
    nextToTry: SugarStep | null
  }
  ice: {
    steps: Bucket<IceStep>[]
    recorded: number
    usual: IceStep | null
    best: IceStep | null
  }
  toppings: {
    /** Toppings that lift their scores, biggest lift first. */
    keepers: Bucket<string>[]
    /** Toppings that drag their scores down. */
    skips: Bucket<string>[]
    /** Every topping they've had, most ordered first. */
    all: Bucket<string>[]
  }
  /** Drink families, most ordered first. */
  drinks: Bucket<string>[]
  /** The shop they've logged most (not "made at home"). */
  goTo: { id: string; name: string; count: number; avg: number } | null
  /** The order this read would place for them, line by line. */
  order: { drink: string | null; sugar: SugarStep | null; ice: IceStep | null; toppings: string[] } | null
  /** One sentence that sums it up, or null when there's too little to say. */
  summary: string | null
}

const round1 = (n: number) => Math.round(n * 10) / 10
const mean = (xs: number[]) => (xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length)

function scoreOf(c: SweetSpotCup) {
  const n = Number(c.score)
  return Number.isFinite(n) ? n : null
}

export function sugarOf(c: SweetSpotCup): SugarStep | null {
  const raw = c.taste_attributes?.sugar_level
  if (raw == null || raw === "") return null
  const n = Number(raw)
  return (SUGAR_STEPS as readonly number[]).includes(n) ? (n as SugarStep) : null
}

export function iceOf(c: SweetSpotCup): IceStep | null {
  const raw = c.taste_attributes?.ice_level
  return raw && (ICE_STEPS as readonly string[]).includes(raw) ? (raw as IceStep) : null
}

export function drinkOf(c: SweetSpotCup): string | null {
  const d = c.taste_attributes?.drink_type ?? c.category
  return d && d.trim() ? d.trim().toLowerCase() : null
}

function toppingsOf(c: SweetSpotCup) {
  return [...new Set((c.toppings ?? []).filter(t => t && t !== "no topping"))]
}

const isHome = (p: SweetSpotCup["place"]) => p?.google_place_id === HOME_PLACE_ID

/** Groups scored sips by a key; lift is measured against the sips that have a key at all. */
function buckets<K>(cups: SweetSpotCup[], keysOf: (c: SweetSpotCup) => K[], order?: readonly K[]): { list: Bucket<K>[]; recorded: number } {
  const groups = new Map<K, number[]>()
  const recordedScores: number[] = []
  for (const c of cups) {
    const s = scoreOf(c)
    if (s == null) continue
    const keys = keysOf(c)
    if (keys.length === 0) continue
    recordedScores.push(s)
    for (const k of keys) groups.set(k, [...(groups.get(k) ?? []), s])
  }
  const base = mean(recordedScores)
  const make = (key: K): Bucket<K> => {
    const xs = groups.get(key) ?? []
    const avg = mean(xs)
    return { key, count: xs.length, avg: round1(avg), lift: xs.length ? round1(avg - base) : 0 }
  }
  const list = order ? order.map(make) : [...groups.keys()].map(make).sort((a, b) => b.count - a.count || b.avg - a.avg)
  return { list, recorded: recordedScores.length }
}

/** Most ordered; ties go to the better-scoring one. */
function usualOf<K>(list: Bucket<K>[]): K | null {
  const top = [...list].filter(b => b.count > 0).sort((a, b) => b.count - a.count || b.avg - a.avg)[0]
  return top ? top.key : null
}

/** Best scoring with enough sips and a real lift over the rest. */
function bestOf<K>(list: Bucket<K>[]): K | null {
  const top = [...list].filter(b => b.count >= MIN_SAMPLE && b.lift >= LIFT).sort((a, b) => b.avg - a.avg || b.count - a.count)[0]
  return top ? top.key : null
}

/** The untried sugar step beside the sweet spot, on the side that isn't scoring worse. */
function nextSugarToTry(steps: Bucket<SugarStep>[], spot: SugarStep | null): SugarStep | null {
  if (spot == null) return null
  const i = SUGAR_STEPS.indexOf(spot)
  const below = steps[i - 1]
  const above = steps[i + 1]
  const candidates = [below, above].filter((b): b is Bucket<SugarStep> => !!b && b.count === 0)
  const first = candidates[0]
  if (!first) return null
  if (candidates.length === 1) {
    // Only suggest moving away from a side that scores worse, never toward it.
    const other = first === below ? above : below
    if (other && other.count > 0 && other.avg >= (steps[i]?.avg ?? 0)) return null
  }
  // Both sides untried: less sugar is the gentler experiment.
  return first.key
}

export function sugarWords(s: SugarStep) {
  return s === 0 ? "unsweetened" : s === 25 ? "barely sweet" : s === 50 ? "half sweet" : s === 75 ? "on the sweet side" : "full sweet"
}

export function iceWords(i: IceStep) {
  return i === "no ice" ? "no ice" : i === "less" ? "light ice" : i === "extra" ? "extra ice" : "regular ice"
}

export function iceShort(i: IceStep) {
  return i === "less" ? "less ice" : i === "extra" ? "extra ice" : i === "regular" ? "regular ice" : "no ice"
}

export function withArticle(word: string) {
  return /^[aeiou]/i.test(word) ? `an ${word}` : `a ${word}`
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function joinWords(parts: string[]) {
  if (parts.length <= 1) return parts.join("")
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`
}

export function readSweetSpot(cups: SweetSpotCup[]): SweetSpot {
  const scored = cups.filter(c => scoreOf(c) != null)
  const sips = scored.length
  const ready = sips >= SWEET_SPOT_MIN_SIPS

  const sugar = buckets<SugarStep>(scored, c => { const s = sugarOf(c); return s == null ? [] : [s] }, SUGAR_STEPS)
  const ice = buckets<IceStep>(scored, c => { const i = iceOf(c); return i ? [i] : [] }, ICE_STEPS)
  // Lift for toppings is measured against every sip, topped or not.
  const tops = buckets<string>(scored, toppingsOf)
  const overall = mean(scored.map(c => scoreOf(c) as number))
  const topList = tops.list.map(b => ({ ...b, lift: round1(b.avg - overall) }))
  const drinks = buckets<string>(scored, c => { const d = drinkOf(c); return d ? [d] : [] }).list

  const sugarUsual = usualOf(sugar.list)
  const sugarBest = bestOf(sugar.list)
  const iceUsual = usualOf(ice.list)
  const iceBest = bestOf(ice.list)
  const keepers = topList.filter(b => b.count >= MIN_SAMPLE && b.lift >= LIFT).sort((a, b) => b.lift - a.lift)
  const skips = topList.filter(b => b.count >= MIN_SAMPLE && b.lift <= DRAG).sort((a, b) => a.lift - b.lift)

  const shops = new Map<string, { id: string; name: string; scores: number[] }>()
  for (const c of scored) {
    if (!c.place || isHome(c.place)) continue
    const e = shops.get(c.place_id) ?? { id: c.place_id, name: c.place.name, scores: [] }
    e.scores.push(scoreOf(c) as number)
    shops.set(c.place_id, e)
  }
  const shop = [...shops.values()].sort((a, b) => b.scores.length - a.scores.length || mean(b.scores) - mean(a.scores))[0]
  const goTo = shop && shop.scores.length >= MIN_SAMPLE ? { id: shop.id, name: shop.name, count: shop.scores.length, avg: round1(mean(shop.scores)) } : null

  const bestDrink = bestOf(drinks) ?? usualOf(drinks)
  const spotSugar = sugarBest ?? sugarUsual
  const spotIce = iceBest ?? iceUsual
  const orderToppings = (keepers.length ? keepers : topList.filter(b => b.count >= MIN_SAMPLE && b.lift > DRAG)).slice(0, 2).map(b => b.key)
  const order = ready && (bestDrink || spotSugar != null || spotIce || orderToppings.length)
    ? { drink: bestDrink, sugar: spotSugar, ice: spotIce, toppings: orderToppings }
    : null

  let summary: string | null = null
  if (ready) {
    const how = [
      ...(spotSugar != null ? [sugarWords(spotSugar)] : []),
      ...(spotIce ? [iceWords(spotIce)] : []),
    ]
    const head = how.length ? how.join(", ") : null
    const topping = keepers[0]?.key ?? (orderToppings[0] ?? null)
    const parts: string[] = []
    if (head) parts.push(capitalize(head))
    if (topping) parts.push(`${parts.length ? "all about the" : "All about the"} ${topping}`)
    if (bestDrink) {
      const tail = `${withArticle(bestDrink)} person at heart`
      summary = parts.length ? `${joinWords(parts)} — ${tail}.` : `${capitalize(tail)}.`
    } else if (parts.length) {
      summary = `${joinWords(parts)}.`
    }
  }

  return {
    sips,
    ready,
    toReady: Math.max(0, SWEET_SPOT_MIN_SIPS - sips),
    avg: round1(overall),
    sugar: { steps: sugar.list, recorded: sugar.recorded, usual: sugarUsual, best: sugarBest, nextToTry: ready ? nextSugarToTry(sugar.list, spotSugar) : null },
    ice: { steps: ice.list, recorded: ice.recorded, usual: iceUsual, best: iceBest },
    toppings: { keepers, skips, all: topList },
    drinks,
    goTo,
    order,
    summary,
  }
}

export interface FriendPick {
  cup: SweetSpotCup
  /** Why it fits, in a few words ("50% sugar, like you"). */
  reasons: string[]
}

/**
 * Friends' best sips that fit your sweet spot, at shops you haven't logged.
 * One per shop, at most `limit`, best fit first.
 */
export function friendPicks(spot: SweetSpot, friendCups: SweetSpotCup[], { triedPlaceIds, limit = 3 }: { triedPlaceIds: string[]; limit?: number }): FriendPick[] {
  if (!spot.ready || !spot.order) return []
  const tried = new Set(triedPlaceIds)
  const { sugar, drink, toppings } = spot.order
  const ranked = friendCups
    .filter(c => (scoreOf(c) ?? 0) >= FRIEND_PICK_MIN && c.place && !isHome(c.place) && !tried.has(c.place_id))
    .map(c => {
      const reasons: string[] = []
      const s = sugarOf(c)
      if (sugar != null && s != null && Math.abs(s - sugar) <= 25) reasons.push(s === sugar ? `${s}% sugar, like you` : `${s}% sugar, near yours`)
      const d = drinkOf(c)
      if (drink && d === drink) reasons.push(`${d}, your favourite`)
      const shared = toppingsOf(c).filter(t => toppings.includes(t))
      if (shared.length) reasons.push(`with ${shared[0]}`)
      return { cup: c, reasons }
    })
    .filter(p => p.reasons.length > 0)
    .sort((a, b) => b.reasons.length - a.reasons.length || (scoreOf(b.cup) ?? 0) - (scoreOf(a.cup) ?? 0))

  const seen = new Set<string>()
  const out: FriendPick[] = []
  for (const p of ranked) {
    if (seen.has(p.cup.place_id)) continue
    seen.add(p.cup.place_id)
    out.push(p)
    if (out.length >= limit) break
  }
  return out
}

/** Where two people's sweet spots agree, in plain words ("you both go half sweet"). */
export function commonGround(mine: SweetSpot, theirs: SweetSpot): string[] {
  if (!mine.ready || !theirs.ready || !mine.order || !theirs.order) return []
  const out: string[] = []
  const a = mine.order
  const b = theirs.order
  if (a.sugar != null && a.sugar === b.sugar) out.push(`you both go ${sugarWords(a.sugar)}`)
  else if (a.sugar != null && b.sugar != null && Math.abs(a.sugar - b.sugar) >= 50) {
    out.push(b.sugar > a.sugar ? "they like it a lot sweeter than you" : "they like it a lot less sweet than you")
  }
  if (a.ice && a.ice === b.ice) out.push(`you both take ${iceWords(a.ice)}`)
  if (a.drink && a.drink === b.drink) out.push(`you’re both ${withArticle(a.drink)} people`)
  const shared = a.toppings.filter(t => b.toppings.includes(t))
  if (shared.length) out.push(`you both add ${joinWords(shared)}`)
  return out
}
