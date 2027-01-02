"use client"

import { useEffect, useRef, type ReactNode } from "react"
import Photo from "../feel/Photo"
import { MAX_PHOTOS, addPhotos, makeCover, type ReviewPhoto } from "./photos"

/** Your photos in a row: add, take away, or tap one to make it the cover. `empty` is shown before there are any. */
export default function PhotoPicker({ id, photos, onChange, size = 96, empty, disabled = false }: {
  id: string
  photos: ReviewPhoto[]
  onChange: (photos: ReviewPhoto[]) => void
  size?: number
  empty?: ReactNode
  disabled?: boolean
}) {
  const made = useRef(new Set<string>())
  useEffect(() => {
    const urls = made.current
    return () => { for (const url of urls) URL.revokeObjectURL(url) }
  }, [])
  const pick = (files: FileList | null) => {
    const picked = [...(files ?? [])].map(file => {
      const url = URL.createObjectURL(file)
      made.current.add(url)
      return { url, file }
    })
    if (picked.length > 0) onChange(addPhotos(photos, picked))
  }
  return (
    <div>
      {photos.length < MAX_PHOTOS && (
        <input id={id} type="file" accept="image/*" multiple className="sr-only" disabled={disabled} aria-label="Add photos"
          onChange={e => { pick(e.target.files); e.target.value = "" }} />
      )}
      {photos.length === 0 && empty ? <label htmlFor={id} style={{ display: "block", cursor: "pointer" }}>{empty}</label> : (
        <ul aria-label="Your photos" style={{ display: "flex", gap: 10, overflowX: "auto", margin: 0, padding: "8px 8px 2px 0", listStyle: "none" }}>
          {photos.map((p, i) => (
            <li key={p.url} className={p.file ? "rise" : undefined} style={{ position: "relative", flex: "none" }}>
              <button type="button" disabled={disabled || i === 0} onClick={() => onChange(makeCover(photos, i))} aria-label={i === 0 ? "Cover photo" : `Make photo ${i + 1} the cover`}
                style={{ display: "block", width: size, height: size, padding: 0, border: "none", borderRadius: 16, overflow: "hidden", background: "var(--c-tint)", cursor: i === 0 ? "default" : "pointer" }}>
                {p.file
                  ? <img src={p.url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                  : <Photo src={p.url} alt="" sizes={`${size}px`} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />}
              </button>
              {i === 0 && photos.length > 1 && <span aria-hidden="true" style={{ position: "absolute", left: 6, bottom: 6, padding: "2px 8px", borderRadius: 10, background: "var(--c-paper)", fontSize: 12, fontWeight: 600, pointerEvents: "none" }}>cover</span>}
              <button type="button" disabled={disabled} aria-label={`Remove photo ${i + 1}`} onClick={() => onChange(photos.filter(x => x !== p))}
                style={{ position: "absolute", top: -8, right: -8, width: 40, height: 40, display: "flex", alignItems: "center", justifyContent: "center", padding: 0, border: "none", background: "none", cursor: "pointer" }}>
                <span style={{ width: 26, height: 26, borderRadius: 13, display: "flex", alignItems: "center", justifyContent: "center", background: "var(--c-ink)" }}>
                  <svg width="10" height="10" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M2 2 L12 12M12 2 L2 12" stroke="var(--c-bg)" strokeWidth="2" strokeLinecap="round" /></svg>
                </span>
              </button>
            </li>
          ))}
          {photos.length < MAX_PHOTOS && (
            <li style={{ flex: "none" }}>
              <label htmlFor={id} style={{ width: size, height: size, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6, border: "1.5px dashed var(--c-rule)", borderRadius: 16, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 2v12M2 8h12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
                {photos.length === 0 ? "add photo" : "add more"}
              </label>
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
