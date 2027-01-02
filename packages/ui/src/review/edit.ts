export interface ReviewEdit { item_name: string; score: number; note: string | null }

/** What changed, tidied and ready to save. Null when there's nothing to save; an error when it can't be. */
export function changedReview(before: ReviewEdit, after: { item_name: string; score: number; note: string }): Partial<ReviewEdit> | null | { error: string } {
  const item_name = after.item_name.trim()
  if (!item_name) return { error: "What did you order?" }
  const note = after.note.trim() || null
  const changes: Partial<ReviewEdit> = {}
  if (item_name !== before.item_name) changes.item_name = item_name
  if (after.score !== before.score) changes.score = after.score
  if (note !== (before.note?.trim() || null)) changes.note = note
  return Object.keys(changes).length > 0 ? changes : null
}
