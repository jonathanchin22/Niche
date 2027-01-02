"use client"

import { useState } from "react"
import ScorePicker from "../score/ScorePicker"
import { changedReview, type ReviewEdit } from "./edit"
import PhotoPicker from "./PhotoPicker"
import { photosChanged, savedPhotos, type ReviewPhoto } from "./photos"

/** Edits your own review in place: the photos, the drink, the score and the note. Uses the app's buttons, fields and colours. */
export default function EditReview({ review, photos: before, onSave, onClose }: {
  review: ReviewEdit
  photos: string[]
  /** Saves the changed fields, and the photos if those changed; throws if it couldn't. */
  onSave: (changes: Partial<ReviewEdit>, photos: ReviewPhoto[] | null) => Promise<void>
  onClose: () => void
}) {
  const [photos, setPhotos] = useState<ReviewPhoto[]>(() => savedPhotos(before))
  const [drink, setDrink] = useState(review.item_name)
  const [score, setScore] = useState(review.score)
  const [note, setNote] = useState(review.note ?? "")
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const save = async () => {
    const changes = changedReview(review, { item_name: drink, score, note })
    const newPhotos = photosChanged(before, photos) ? photos : null
    if (!changes && !newPhotos) { onClose(); return }
    if (changes && "error" in changes) { setError(changes.error); return }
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
        <input id="edit-drink" className="line-input" value={drink} maxLength={120} onChange={e => setDrink(e.target.value)} style={{ height: 44, fontSize: 17 }} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
          <span id="edit-score-label" className="t-label">how was it?</span>
          <span className="t-score" style={{ fontSize: 40, lineHeight: 0.8 }} aria-live="polite">{score.toFixed(1)}</span>
        </div>
        <ScorePicker value={score} onChange={setScore} idPrefix="edit-score" />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <label htmlFor="edit-note" className="t-label">your note</label>
        <textarea id="edit-note" className="line-input" rows={3} value={note} maxLength={500} onChange={e => setNote(e.target.value)}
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
