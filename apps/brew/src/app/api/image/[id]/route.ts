import { getServerSession } from "@niche/auth/server"
import { inlineImageResponse } from "@niche/database"

/** A photo from before they went to storage (migration 018). Public, like the page it's on. */
export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const { supabase } = await getServerSession()
  return inlineImageResponse(supabase, params.id)
}
