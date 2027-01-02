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
  /** How an unreviewed place is drawn: a plain ring, or the app's own mark. */
  mark?: "ring" | "pearl" | "bean"
  /** The selected pin. Defaults to `pin`. */
  pinActive?: string
  /** CSS font families for scores on pins and words in speech bubbles. */
  scoreFont?: string
  quoteFont?: string
}
