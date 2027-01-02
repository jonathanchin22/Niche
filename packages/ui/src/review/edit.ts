/** What every app lets you change about your own review. Apps add their own fields to it. */
export interface ReviewEdit { item_name: string; score: number; note: string | null; tags: string[] }

/** The order you tapped things in doesn't count as a change. */
const same = (a: unknown, b: unknown) => JSON.stringify(Array.isArray(a) ? [...a].sort() : a ?? null) === JSON.stringify(Array.isArray(b) ? [...b].sort() : b ?? null)

/** What changed, tidied and ready to save. `changes` is null when there's nothing to save; an error when it can't be. */
export function changedReview<E extends ReviewEdit>(before: E, after: E): { changes: Partial<E> | null } | { error: string } {
  const tidy: E = { ...after, item_name: after.item_name.trim(), note: after.note?.trim() || null }
  if (!tidy.item_name) return { error: "What did you order?" }
  const was: E = { ...before, note: before.note?.trim() || null }
  const changes: Partial<E> = {}
  for (const key of Object.keys(tidy) as (keyof E)[]) if (!same(was[key], tidy[key])) changes[key] = tidy[key]
  return { changes: Object.keys(changes).length > 0 ? changes : null }
}
