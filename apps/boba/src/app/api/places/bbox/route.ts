import { NextResponse, type NextRequest } from "next/server"
import { getServerSession } from "@niche/auth/server"
import { getPlacesInBounds, parseBounds, parseLatLng } from "@niche/database"
import { APP_ID } from "@/lib/boba"

export const dynamic = "force-dynamic"

/**
 * The places on the map's screen: `bounds=west,south,east,north`, and
 * optionally `from=lat,lng` (you) to measure distances from. A small view
 * of an area that hasn't been seeded yet is seeded from OpenStreetMap first
 * (OVERPASS_URL overrides the endpoint, as for /api/places/near).
 */
export async function GET(request: NextRequest) {
  const { supabase, user } = await getServerSession()
  const bounds = parseBounds(request.nextUrl.searchParams.get("bounds"))
  if (!bounds) return NextResponse.json({ error: "bounds=west,south,east,north is required" }, { status: 400 })
  const from = parseLatLng(request.nextUrl.searchParams.get("from"))

  try {
    const result = await getPlacesInBounds(supabase, {
      app_id: APP_ID,
      niche: "boba",
      bounds,
      from,
      // Visitors see what we have; filling in a new area is for people who've joined.
      seed: !!user,
      overpassEndpoints: process.env.OVERPASS_URL ? [process.env.OVERPASS_URL] : undefined,
    })
    return NextResponse.json(result, { headers: { "Cache-Control": "private, max-age=60" } })
  } catch (error) {
    console.error("places/bbox failed:", error)
    return NextResponse.json({ error: "Couldn't load places on the map" }, { status: 500 })
  }
}
