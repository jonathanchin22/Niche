"use client"

import { EditReview, type ReviewEdit, type ReviewPhoto } from "@niche/ui/review"
import EditWhere from "./EditWhere"
import { TastingNotes } from "./TastingNotes"
import type { PickedPlace } from "./PlacePicker"

/** Everything about your own cup that you can change: whatever you can log. */
export interface MyEdit extends ReviewEdit { place: PickedPlace | null }

export default function EditMine({ review, photos, onSave, onClose }: {
  review: MyEdit
  photos: string[]
  onSave: (changes: Partial<MyEdit>, photos: ReviewPhoto[] | null) => Promise<void>
  onClose: () => void
}) {
  return (
    <EditReview review={review} photos={photos} onSave={onSave} onClose={onClose}
      check={draft => (draft.place ? null : "Where was it? Pick a café, or “at home”.")}
      where={(draft, change) => <EditWhere original={review.place} place={draft.place} onChange={place => change({ place })} />}
      details={(draft, change) => <TastingNotes value={draft.tags} onChange={tags => change({ tags })} />} />
  )
}
