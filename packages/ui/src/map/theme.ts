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
  /** Where the shops are: commercial and retail areas. Defaults to `landuse`. */
  town?: string
  /** Universities, schools and hospitals. Defaults to `landuse`. */
  campus?: string
  /** Motorways and trunk roads, the lines between parts of a city. Defaults to `roadMajor`. */
  highway?: string
  /** City and district borders. Defaults to `rail`. */
  border?: string
  roadMajor: string
  roadMinor: string
  roadCasing: string
  rail: string
  label: string
  /** Names of shops, and of cities and neighbourhoods. Default to `label`. */
  name?: string
  placeName?: string
  /** Names of neighbourhoods, kept fainter than the shops. Defaults to `placeName`. */
  areaName?: string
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
