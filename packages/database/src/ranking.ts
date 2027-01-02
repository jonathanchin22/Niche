/**
 * A person's ranking is their scores, best first; equal scores put the more
 * recent cup first. (There is no separate "which was better?" order.)
 */
export function byScore(a: { score: number | string; created_at?: string | null }, b: { score: number | string; created_at?: string | null }) {
  return Number(b.score) - Number(a.score) || (b.created_at ?? "").localeCompare(a.created_at ?? "")
}
