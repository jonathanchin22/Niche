/**
 * The colours an app's map is drawn in. The base map is built from these
 * (see style.ts), so it matches the app from the first frame instead of
 * being recoloured after a generic style loads.
 */
export interface MapTheme {
  background: string
  water: string
  park: string
  landuse: string
  building: string
  roadMajor: string
  roadMinor: string
  roadCasing: string
  rail: string
  label: string
  halo: string
  /** A reviewed place's score pin, and its text. */
  pin: string
  pinText: string
  /** An unreviewed place's dot, and the ring of a group of them. */
  dot: string
}
