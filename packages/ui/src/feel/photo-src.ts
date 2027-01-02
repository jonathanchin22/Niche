/** Widths Next's image service makes by default. */
const WIDTHS = [128, 256, 384, 640, 828, 1080] as const

/** Photos it may resize: our storage, and files the app serves itself. */
export const canResize = (src: string) => /^https:\/\/[a-z0-9-]+\.supabase\.co\//.test(src) || (/^\/[^/\\]/.test(src) && !src.startsWith("/_next/"))

const at = (src: string, width: number) => `/_next/image?url=${encodeURIComponent(src)}&w=${width}&q=75`

/** The attributes that let a browser fetch a photo at the size it's shown, not the size it was taken. */
export function photoSources(src: string): { src: string; srcSet?: string } {
  if (!canResize(src)) return { src }
  return { src: at(src, 828), srcSet: WIDTHS.map(w => `${at(src, w)} ${w}w`).join(", ") }
}
