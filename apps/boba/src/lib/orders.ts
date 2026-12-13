// "Order it again": the drinks someone is likely to be logging right now,
// read from their own past cups and from what people order at the shop.
// Pure functions so the log page (server) and the form (client) share them.

import type { BobaIceLevel, BobaSugarLevel } from "@niche/shared-types"
import { ICE_LEVELS, SUGAR_LEVELS, TOPPINGS, iceLabel } from "./boba"

/** The order as you'd say it at the counter. Null means "not recorded". */
export interface Order {
  drink: string
  sugar: BobaSugarLevel | null
  ice: BobaIceLevel | null
  toppings: string[]
}

export interface OrderSuggestion<P = never> extends Order {
  key: string
  /** "yours": something you've logged; "here": what others order at this shop. */
  source: "yours" | "here"
  /** Yours: what you gave it last time. Here: the average. */
  score: number
  /** How many sips it's built from (1 for yours). */
  count: number
  /** Only on your recent orders across shops: where you had it. */
  where?: P | "home"
}

/** The fields an order is read from — any review row has them. */
export interface OrderSource {
  item_name?: string | null
  score: number | string
  taste_attributes?: { sugar_level?: unknown; ice_level?: unknown } | null
  toppings?: string[] | null
}

const KNOWN_TOPPINGS = new Set<string>(TOPPINGS)

export const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/** Only values the form can show; anything else is treated as not recorded. */
export function toOrder(row: OrderSource): Order | null {
  const drink = (row.item_name ?? "").trim()
  if (!drink) return null
  const s = row.taste_attributes?.sugar_level
  const i = row.taste_attributes?.ice_level
  const sugar = (SUGAR_LEVELS as unknown[]).includes(s) ? (s as BobaSugarLevel) : null
  const ice = (ICE_LEVELS as unknown[]).includes(i) ? (i as BobaIceLevel) : null
  const toppings = (row.toppings ?? []).filter(t => KNOWN_TOPPINGS.has(t))
  return { drink, sugar, ice, toppings }
}

/** "50% sugar · less ice · tiger pearls", or "" when nothing was recorded. */
export function orderLine(order: Order) {
  return [
    order.sugar != null ? `${order.sugar}% sugar` : null,
    order.ice ? iceLabel(order.ice) : null,
    ...order.toppings.filter(t => t !== "no topping"),
    order.toppings.includes("no topping") ? "no topping" : null,
  ].filter(Boolean).join(" · ")
}

/**
 * Your last few distinct orders, newest first. Rows must be newest first;
 * `whereKey` tells shops apart, so the same drink at two shops is two orders.
 */
export function recentOrders<P>(
  rows: (OrderSource & { where: P | "home"; whereKey: string })[],
  limit = 4,
): OrderSuggestion<P>[] {
  const seen = new Set<string>()
  const out: OrderSuggestion<P>[] = []
  for (const row of rows) {
    const order = toOrder(row)
    if (!order) continue
    const key = `yours:${row.whereKey}:${order.drink.toLowerCase()}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ ...order, key, source: "yours", score: Number(row.score), count: 1, where: row.where })
    if (out.length === limit) break
  }
  return out
}

/** Most common value; ties go to whichever came first (rows are newest first). */
function mode<T>(values: T[]): T | null {
  const counts = new Map<T, number>()
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1)
  let best: T | null = null
  let bestCount = 0
  counts.forEach((n, v) => { if (n > bestCount) { best = v; bestCount = n } })
  return best
}

/**
 * What to suggest at one shop: your own orders there first (exactly as you
 * had them), then the drinks other people log there most, each in the way
 * most of them ordered it. Rows must be newest first.
 */
export function ordersAtShop(
  rows: (OrderSource & { user_id: string })[],
  userId: string,
  { yours: maxYours = 3, here: maxHere = 4 } = {},
): OrderSuggestion[] {
  const yours: OrderSuggestion[] = []
  const yourDrinks = new Set<string>()
  const groups = new Map<string, { name: string; orders: Order[]; scores: number[] }>()

  for (const row of rows) {
    const order = toOrder(row)
    if (!order) continue
    const name = order.drink.toLowerCase()
    if (row.user_id === userId) {
      if (yourDrinks.has(name)) continue
      yourDrinks.add(name)
      yours.push({ ...order, key: `yours:here:${name}`, source: "yours", score: Number(row.score), count: 1 })
      continue
    }
    const group = groups.get(name) ?? { name: order.drink, orders: [], scores: [] }
    group.orders.push(order)
    group.scores.push(Number(row.score))
    groups.set(name, group)
  }

  const here: OrderSuggestion[] = []
  groups.forEach((g, name) => {
    if (yourDrinks.has(name)) return
    const n = g.orders.length
    // Toppings most people had in it; a one-off topping isn't "the" order.
    const toppingCounts = new Map<string, number>()
    for (const o of g.orders) for (const t of o.toppings) toppingCounts.set(t, (toppingCounts.get(t) ?? 0) + 1)
    const toppings = TOPPINGS.filter(t => (toppingCounts.get(t) ?? 0) * 2 >= n && (toppingCounts.get(t) ?? 0) > 0)
    here.push({
      drink: g.name,
      sugar: mode(g.orders.map(o => o.sugar).filter((v): v is BobaSugarLevel => v != null)),
      ice: mode(g.orders.map(o => o.ice).filter((v): v is BobaIceLevel => v != null)),
      toppings: toppings.includes("no topping") && toppings.length > 1 ? toppings.filter(t => t !== "no topping") : [...toppings],
      key: `here:${name}`,
      source: "here",
      score: g.scores.reduce((a, b) => a + b, 0) / n,
      count: n,
    })
  })
  here.sort((a, b) => b.count - a.count || b.score - a.score)

  return [...yours.slice(0, maxYours), ...here.slice(0, maxHere)]
}

/**
 * While someone types, narrow the list to drinks containing what they've
 * typed. Once the text is exactly one of the drinks (they tapped it), keep the
 * whole list so they can switch.
 */
export function filterByTyped<S extends Order>(list: S[], typed: string): S[] {
  const t = typed.trim().toLowerCase()
  if (!t || list.some(s => sameName(s.drink, t))) return list
  return list.filter(s => s.drink.toLowerCase().includes(t))
}
