/**
 * Every spelling of a topping resolves to one id, so "crystal bobas", "agar
 * boba" and "white pearls" are a single option. The id is also what is shown
 * and what is stored in reviews.toppings.
 *
 * Order matters: specific toppings come before the catch-all "classic boba".
 * Patterns run on normalized text (see `normalize`).
 */
interface ToppingRule { id: string; match: RegExp; common?: boolean }

const PEARL = "(?:boba|pearl|ball|bubble|tapioca)s?"

const RULES: ToppingRule[] = [
  { id: "crystal boba", common: true, match: new RegExp(`\\b(?:crystal|agar|white|clear|konjac) ?${PEARL}\\b`) },
  { id: "popping boba", common: true, match: new RegExp(`\\b(?:(?:mango|lychee|strawberry|peach|passion ?fruit|blueberry) )?(?:popping|bursting|juice) ?${PEARL}\\b`) },
  { id: "tapiochi", match: /\b(?:barley )?tapiochis?\b/ },
  { id: "taro balls", match: /\btaro (?:ball|chunk)s?\b/ },
  { id: "taro paste", match: /\btaro (?:paste|mash|puree)\b|\bmashed taro\b/ },
  { id: "brown sugar boba", common: true, match: new RegExp(`\\b(?:brown sugar|black sugar|tiger) ?${PEARL}\\b`) },
  { id: "cheese foam", common: true, match: /\b(?:sea salt |salted )?(?:cream )?chees[ey] (?:foam|cap|cream|top|topping)\b|\bmilk (?:foam|cap)\b/ },
  { id: "sea salt cream", match: /\bsea (?:salt )?(?:cream|foam)\b|\bsalted cream\b/ },
  { id: "lychee jelly", common: true, match: /\bl[yi]chee jell(?:y|ies)\b/ },
  { id: "grass jelly", common: true, match: /\b(?:grass|herbal) jell(?:y|ies)\b/ },
  { id: "coffee jelly", match: /\bcoffee jell(?:y|ies)\b/ },
  { id: "coconut jelly", match: /\bcoconut jell(?:y|ies)\b|\bnata(?: de coco)?\b/ },
  { id: "fruit jelly", match: /\b(?:fruit|rainbow|mango|peach|strawberry|passion ?fruit|green apple) jell(?:y|ies)\b/ },
  { id: "aloe", match: /\baloe(?: vera)?(?: jell(?:y|ies))?\b/ },
  { id: "pudding", common: true, match: /\b(?:(?:egg|custard|milk) )?puddings?\b/ },
  { id: "creme brulee", match: /\bcreme brulee\b/ },
  { id: "red bean", common: true, match: /\b(?:red|adzuki|azuki) beans?\b/ },
  { id: "oreo crumbs", match: /\boreos?(?: (?:crumb|cookie)s?)?\b|\bcookie crumbs?\b/ },
  { id: "mochi", match: /\bmochis?\b/ },
  { id: "sago", match: /\bsagos?\b/ },
  { id: "classic boba", common: true, match: new RegExp(`\\b(?:(?:classic|regular|original|black|mini|small|honey|golden) )?(?:boba|pearl|tapioca|tapioca ${PEARL})s?\\b`) },
]

export const NO_TOPPING = "no topping"
export const COMMON_TOPPINGS: readonly string[] = RULES.filter(r => r.common).map(r => r.id)
export const MAX_TOPPING_LENGTH = 30
/** Most options a shop ever shows, however many have been logged there. */
export const MAX_SHOP_TOPPINGS = 8
const MAX_SHOP_DRINKS = 5

function normalize(text: string) {
  return text
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
}

function singular(text: string) {
  if (/[^aeiou]ies$/.test(text)) return text.replace(/ies$/, "y")
  return /[^s]s$/.test(text) ? text.slice(0, -1) : text
}

/** Known toppings mentioned anywhere in some text, such as a drink name. */
export function toppingsIn(text: string): string[] {
  let rest = normalize(text)
  const found: string[] = []
  for (const { id, match } of RULES) {
    if (!match.test(rest)) continue
    found.push(id)
    rest = rest.replace(new RegExp(match, "g"), "|")
  }
  return found
}

/** What someone typed or stored → topping ids. Anything unknown is kept, tidied up. */
export function toToppings(text: string): string[] {
  const ids = text.split(/[,;+&/]/).flatMap(part => {
    const clean = normalize(part)
    if (!clean) return []
    if (/^(?:none|no toppings?)$/.test(clean)) return [NO_TOPPING]
    const known = toppingsIn(clean)
    return known.length > 0 ? known : [singular(clean.slice(0, MAX_TOPPING_LENGTH).trim())]
  })
  return [...new Set(ids)]
}

/** Stored toppings, old spellings included, as ids worth showing. */
export function shownToppings(stored: readonly string[] | null | undefined): string[] {
  return [...new Set((stored ?? []).flatMap(toToppings))].filter(t => t !== NO_TOPPING)
}

export interface ShopLog { item_name: string | null; toppings: string[] | null }
export interface ShopMenu { toppings: string[]; drinks: string[] }

/** Most-logged names first; spellings that differ only in spacing or case count as one. */
function rank(names: string[], limit: number) {
  const entries = new Map<string, { name: string; count: number }>()
  for (const name of names) {
    const key = normalize(name).replace(/ /g, "")
    if (!key) continue
    const entry = entries.get(key) ?? { name, count: 0 }
    entry.count += 1
    entries.set(key, entry)
  }
  return [...entries.values()]
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, limit)
    .map(e => e.name)
}

/** A shop's menu, as far as its logs show: picked toppings plus ones named in the drink. */
export function buildShopMenu(logs: readonly ShopLog[]): ShopMenu {
  return {
    toppings: rank(logs.flatMap(l => [...new Set([...shownToppings(l.toppings), ...toppingsIn(l.item_name ?? "")])]), MAX_SHOP_TOPPINGS),
    drinks: rank(logs.flatMap(l => l.item_name?.trim() || []), MAX_SHOP_DRINKS),
  }
}
