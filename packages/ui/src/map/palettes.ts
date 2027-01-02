import { mapShades } from "./shades"

/** A colour someone can pick for their map, named after a drink. Keep ids stable: they're saved on people's devices. */
export interface MapPalette { id: string; name: string; hue: number; saturation: number }

/** An app's map colours, its default first. */
export type MapPalettes = readonly [MapPalette, ...MapPalette[]]

export const BOBA_PALETTES: MapPalettes = [
  { id: "jasmine", name: "jasmine milk tea", hue: 100, saturation: 38 },
  { id: "taro", name: "taro", hue: 285, saturation: 30 },
  { id: "milk-tea", name: "milk tea", hue: 34, saturation: 45 },
  { id: "matcha", name: "matcha", hue: 82, saturation: 42 },
  { id: "jade-oolong", name: "jade oolong", hue: 153, saturation: 30 },
  { id: "mint", name: "mint tea", hue: 158, saturation: 43 },
  { id: "sea-salt", name: "sea salt foam", hue: 172, saturation: 40 },
  { id: "butterfly-pea", name: "butterfly pea", hue: 202, saturation: 50 },
  { id: "lavender", name: "lavender milk", hue: 262, saturation: 42 },
  { id: "strawberry", name: "strawberry milk", hue: 345, saturation: 42 },
  { id: "peach", name: "peach oolong", hue: 20, saturation: 50 },
  { id: "earl-grey", name: "earl grey", hue: 150, saturation: 5 },
]

export const BREW_PALETTES: MapPalettes = [
  { id: "house", name: "house blend", hue: 32, saturation: 38 },
  { id: "latte", name: "latte", hue: 36, saturation: 52 },
  { id: "oat", name: "oat milk", hue: 42, saturation: 30 },
  { id: "cascara", name: "cascara", hue: 16, saturation: 48 },
  { id: "rose-latte", name: "rose latte", hue: 5, saturation: 32 },
  { id: "mocha", name: "mocha", hue: 22, saturation: 20 },
  { id: "sage-latte", name: "sage latte", hue: 110, saturation: 16 },
  { id: "blueberry", name: "blueberry", hue: 220, saturation: 24 },
  { id: "nitro", name: "nitro", hue: 35, saturation: 8 },
]

/** The saved palette, or the app's default if nothing (or something we no longer have) is saved. */
export const findPalette = (palettes: MapPalettes, id: string | null): MapPalette => palettes.find(p => p.id === id) ?? palettes[0]

export const paletteShades = (p: MapPalette) => mapShades(p.hue, p.saturation)
