import type { BobaDrinkType, BobaIceLevel, BobaSugarLevel, BobaTasteAttributes } from "@niche/shared-types"

/** How you had it. Null is "didn't say", not zero. */
export interface Order { sugar: BobaSugarLevel | null; ice: BobaIceLevel | null; toppings: string[]; tags: string[] }

/**
 * An order as it's saved. Only what was actually picked, with no invented
 * defaults, and keeping anything else already known about the drink.
 */
export function tasteOf(
  before: Partial<BobaTasteAttributes> | null | undefined,
  { sugar, ice, kind }: { sugar: BobaSugarLevel | null; ice: BobaIceLevel | null; kind: BobaDrinkType | null },
): Partial<BobaTasteAttributes> | null {
  const { sugar_level: _sugar, ice_level: _ice, drink_type: _kind, ...rest } = before ?? {}
  const taste = { ...rest, ...(kind ? { drink_type: kind } : {}), ...(sugar != null ? { sugar_level: sugar } : {}), ...(ice ? { ice_level: ice } : {}) }
  return Object.keys(taste).length > 0 ? taste : null
}
