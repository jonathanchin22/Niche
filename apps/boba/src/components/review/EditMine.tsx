"use client"

import { EditReview, type ReviewEdit, type ReviewPhoto } from "@niche/ui/review"
import type { Order } from "@/lib/order"
import EditWhere from "./EditWhere"
import OrderFields from "./OrderFields"
import type { PickedPlace } from "./PlacePicker"
import { useShopMenu } from "./useShopMenu"

/** Everything about your own sip that you can change: whatever you can log. */
export interface MyEdit extends ReviewEdit, Order { place: PickedPlace | null }

function EditOrder({ draft, change }: { draft: MyEdit; change: (fields: Partial<MyEdit>) => void }) {
  const menu = useShopMenu(draft.place)
  return <OrderFields value={draft} shopName={draft.place?.name ?? null} shopToppings={menu.toppings} onChange={change} />
}

export default function EditMine({ review, photos, onSave, onClose }: {
  review: MyEdit
  photos: string[]
  onSave: (changes: Partial<MyEdit>, photos: ReviewPhoto[] | null) => Promise<void>
  onClose: () => void
}) {
  return (
    <EditReview review={review} photos={photos} onSave={onSave} onClose={onClose}
      check={draft => (draft.place ? null : "Where was it? Pick a shop.")}
      where={(draft, change) => <EditWhere original={review.place} place={draft.place} onChange={place => change({ place })} />}
      details={(draft, change) => <EditOrder draft={draft} change={change} />} />
  )
}
