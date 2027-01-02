export const MAX_PHOTOS = 4

/** A photo on a review: one that's already saved (no file), or one just picked. */
export interface ReviewPhoto { url: string; file?: File }

export const savedPhotos = (urls: readonly string[]): ReviewPhoto[] => urls.map(url => ({ url }))

/** Adds what was picked, up to the limit. */
export const addPhotos = <T>(have: readonly T[], picked: readonly T[]): T[] => [...have, ...picked].slice(0, MAX_PHOTOS)

/** The first photo is the cover: it's the one shown in feeds. */
export const makeCover = <T>(photos: readonly T[], i: number): T[] => {
  const cover = photos[i]
  return cover === undefined ? [...photos] : [cover, ...photos.filter((_, k) => k !== i)]
}

/** Whether there's anything to save: added, removed or in a new order. */
export const photosChanged = (before: readonly string[], after: readonly ReviewPhoto[]) =>
  before.length !== after.length || after.some((p, i) => !!p.file || p.url !== before[i])

/** A phone photo at a sensible size, as a JPEG. */
export async function compressPhoto(file: File, maxWidth = 1400): Promise<Blob> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error("Couldn’t read that photo. Try another."))
      img.src = url
    })
    const scale = Math.min(1, maxWidth / img.width)
    const canvas = document.createElement("canvas")
    canvas.width = Math.round(img.width * scale)
    canvas.height = Math.round(img.height * scale)
    canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.82))
    if (!blob) throw new Error("Couldn’t read that photo. Try another.")
    return blob
  } finally {
    URL.revokeObjectURL(url)
  }
}
