import type { SupabaseClient } from "@supabase/supabase-js"

/** Says a place is closed (true) or open (false), or takes that back (null). Resolves to whether it now counts as closed. */
export async function sayPlaceClosed(supabase: SupabaseClient, place_id: string, closed: boolean | null): Promise<boolean> {
  const { data, error } = await supabase.rpc("say_place_closed", { p_place_id: place_id, p_closed: closed })
  if (error) throw error
  return data === true
}

/** What you've said about whether a place is closed, if anything. */
export async function getMyClosedReport(supabase: SupabaseClient, place_id: string, user_id: string): Promise<boolean | null> {
  const { data } = await supabase.from("place_status_votes").select("closed").eq("place_id", place_id).eq("user_id", user_id).maybeSingle()
  return data?.closed ?? null
}
