"use client"

import { useState, type ReactNode } from "react"
import ScorePicker from "../score/ScorePicker"
import { changedReview, type ReviewEdit } from "./edit"
import PhotoPicker from "./PhotoPicker"
import { photosChanged, savedPhotos, type ReviewPhoto } from "./photos"

/** Edits your own review in place: everything you could fill in when you logged it. Uses the app's buttons, fields and colours. */
export default function EditReview<E extends ReviewEdit>({ review, photos: before, where, details, check, onSave, onClose }: {
  review: E
  photos: string[]
  /** The app's own fields: where it was, under the drink, and the rest of the order, under the score. */
  where: (draft: E, change: (fields: Partial<E>) => void) => ReactNode
  details: (draft: E, change: (fields: Partial<E>) => void) => ReactNode
  /** What's still missing, if anything. */
  check?: (draft: E) => string | null
  /** Saves the changed fields, and the photos if those changed; throws if it couldn't. */
  onSave: (changes: Partial<E>, photos: ReviewPhoto[] | null) => Promise<void>
  onClose: () => void
}) {
  const [photos, setPhotos] = useState<ReviewPhoto[]>(() => savedPhotos(before))
  const [draft, setDraft] = useState(review)
  const change = (fields: Partial<E>) => setDraft(d => ({ ...d, ...fields }))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const save = async () => {
    const missing = check?.(draft)
    if (missing) { setError(missing); return }
    const edited = changedReview(review, draft)
    if ("error" in edited) { setError(edited.error); return }
    const { changes } = edited
    const newPhotos = photosChanged(before, photos) ? photos : null
    if (!changes && !newPhotos) { onClose(); return }
    setSaving(true)
    setError(null)
    try {
      await onSave(changes ?? {}, newPhotos)
      onClose()
    } catch {
      setError("Couldn't save your changes. Try again.")
      setSaving(false)
    }
  }

  return (
    <form aria-label="Edit your review" onSubmit={e => { e.preventDefault(); void save() }}
      style={{ margin: "24px 24px 0", padding: 18, display: "flex", flexDirection: "column", gap: 22, background: "var(--c-paper)", border: "1px solid var(--c-rule)", borderRadius: 20 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <span className="t-label">photos</span>
        <PhotoPicker id="edit-photos" photos={photos} onChange={setPhotos} disabled={saving} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <label htmlFor="edit-drink" className="t-label">what you had</label>
        <input id="edit-drink" className="line-input" value={draft.item_name} maxLength={120} onChange={e => setDraft(d => ({ ...d, item_name: e.target.value }))} style={{ height: 44, fontSize: 17 }} />
      </div>
      {where(draft, change)}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
          <span id="edit-score-label" className="t-label">how was it?</span>
          <span className="t-score" style={{ fontSize: 40, lineHeight: 0.8 }} aria-live="polite">{draft.score.toFixed(1)}</span>
        </div>
        <ScorePicker value={draft.score} onChange={score => setDraft(d => ({ ...d, score }))} idPrefix="edit-score" />
      </div>
      {details(draft, change)}
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <label htmlFor="edit-note" className="t-label">your note</label>
        <textarea id="edit-note" className="line-input" rows={3} value={draft.note ?? ""} maxLength={500} onChange={e => setDraft(d => ({ ...d, note: e.target.value }))}
          style={{ padding: "8px 0", fontFamily: "var(--font-hand)", fontSize: 24, lineHeight: 1.2, resize: "none" }} />
      </div>
      {error && <p role="alert" style={{ fontSize: 14, fontWeight: 600 }}>{error}</p>}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <button type="button" className="btn btn-secondary" disabled={saving} onClick={onClose} style={{ padding: 0 }}>cancel</button>
        <button type="submit" className="btn btn-primary" disabled={saving} style={{ padding: 0 }}>{saving ? "saving…" : "save"}</button>
      </div>
    </form>
  )
}
