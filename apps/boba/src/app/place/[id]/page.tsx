import Link from "next/link"
import { notFound } from "next/navigation"
import { getServerSession } from "@niche/auth/server"
import { getFirstLog, getFollowing, getMyClosedReport, getPlaceById, getPlaceReviews, getShopLogs, isPlaceSaved } from "@niche/database"
import { Photo } from "@niche/ui/feel"
import AppShell from "@/components/ui/AppShell"
import BackButton from "@/components/ui/BackButton"
import PlaceMapCard from "@/components/map/PlaceMapCard"
import PinPlaceButton from "@/components/map/PinPlaceButton"
import ClosedReport from "@/components/place/ClosedReport"
import SavePlace from "@/components/place/SavePlace"
import { CupTile, PlusIcon, SectionHeading } from "@/components/ui/Primitives"
import { APP_ID, formatScore, type Cup, type Person } from "@/lib/boba"
import { buildShopMenu } from "@/lib/toppings"

export default async function PlacePage({ params }: { params: { id: string } }) {
  const { supabase, user } = await getServerSession()
  if (!user) return null

  const [place, items, following, firstLog, saidClosed, saved] = await Promise.all([
    getPlaceById(supabase, params.id),
    getPlaceReviews(supabase, { place_id: params.id, limit: 60 }),
    getFollowing(supabase, user.id),
    getFirstLog(supabase, params.id).catch(() => null),
    getMyClosedReport(supabase, params.id, user.id),
    isPlaceSaved(supabase, { place_id: params.id, user_id: user.id }).catch(() => false),
  ])
  if (!place) notFound()

  const { toppings } = buildShopMenu(await getShopLogs(supabase, { app_id: APP_ID, shop: { name: place.name, google_place_id: place.google_place_id ?? null } }))

  const reviews = items.map(i => i.review).filter(Boolean) as Cup[]
  const circle = new Set([user.id, ...following.map((f: Person) => f.id)])
  const friendCups = reviews.filter(r => circle.has(r.user_id))
  const gridCups = (friendCups.length > 0 ? friendCups : reviews).slice(0, 9)
  const hero = place.cover_image_url ?? reviews.find(r => r.image_urls?.length)?.image_urls[0] ?? null

  // "What to order": drinks logged here, most-logged first.
  const byDrink = new Map<string, { name: string; scores: number[] }>()
  for (const r of reviews) {
    const name = (r.item_name ?? r.category ?? "").trim()
    if (!name) continue
    const key = name.toLowerCase()
    const entry = byDrink.get(key) ?? { name, scores: [] as number[] }
    entry.scores.push(Number(r.score))
    byDrink.set(key, entry)
  }
  const menu = [...byDrink.values()]
    .map(d => ({ name: d.name, cups: d.scores.length, avg: d.scores.reduce((a, b) => a + b, 0) / d.scores.length }))
    .sort((a, b) => b.cups - a.cups || b.avg - a.avg)
    .slice(0, 5)

  const hasCoords = Number(place.lat) !== 0 || Number(place.lng) !== 0
  const about = [place.kind === "chain" ? "chain" : null, ...(place.descriptors ?? []).slice(0, 3)].filter(Boolean).join(" · ")
  const firstSip = reviews.length === 0
  // Search Google Maps for the café itself (name + address), so directions open
  // its listing, not a dropped pin at bare coordinates.
  const mapsQuery = [
    place.name,
    place.address,
    place.city && !place.address?.toLowerCase().includes(place.city.toLowerCase()) ? place.city : null,
  ].filter(Boolean).join(", ")
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}`

  return (
    <AppShell>
      <div style={{ position: "relative" }}>
        {hero
          ? <Photo src={hero} alt={place.name} eager sizes="(max-width: 430px) 100vw, 430px" style={{ width: "100%", height: 400, objectFit: "cover", background: "var(--c-tint)", borderRadius: "0 0 28px 28px" }} />
          : <div aria-hidden="true" className="t-display" style={{ height: 220, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 120, fontStyle: "italic", color: "var(--c-mid)", background: "var(--c-tint)", borderRadius: "0 0 28px 28px" }}>{place.name.trim()[0]?.toLowerCase()}</div>}
        <div style={{ position: "absolute", top: 52, left: 16 }}><BackButton fallback="/" /></div>
      </div>

      <section style={{ display: "flex", flexDirection: "column", gap: 10, padding: "24px 24px 0" }}>
        <span className="t-label">{["shop", place.city].filter(Boolean).join(" · ")}</span>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 20 }}>
          <h1 className="t-display" style={{ fontSize: place.name.length > 18 ? 40 : 52, overflowWrap: "anywhere" }}>{place.name}</h1>
          {place.avg_score != null && (
            <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 2, flexShrink: 0 }}>
              <span className="t-score" style={{ fontSize: 44 }}>{formatScore(place.avg_score)}</span>
              <span style={{ fontSize: 12, color: "var(--c-mid)" }}>{place.review_count} {place.review_count === 1 ? "sip" : "sips"} logged</span>
            </span>
          )}
        </div>
        {(place.address || about) && (
          <span className="t-meta" style={{ fontSize: 13, lineHeight: 1.5 }}>{[place.address, about].filter(Boolean).join(" — ")}</span>
        )}
        {firstLog && (
          <span className="t-label">
            first logged by <Link href={`/profile/${firstLog.username}`} style={{ textDecoration: "underline", textUnderlineOffset: 3 }}>@{firstLog.username}</Link>
          </span>
        )}
      </section>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10, padding: "22px 24px 0" }}>
        <Link href={`/log?place=${place.id}`} className="btn btn-primary" style={{ gridColumn: "1 / -1" }}><PlusIcon size={14} />{firstSip ? "log the first sip" : "log a drink here"}</Link>
        <SavePlace id={place.id} userId={user.id} saved={saved} />
        <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="btn btn-secondary" style={{ padding: 0 }}>directions ↗</a>
      </div>
      {place.closed && <p className="t-meta" style={{ padding: "14px 24px 0", fontSize: 14 }}>This shop has closed for good.</p>}

      {firstSip && (
        <section style={{ margin: "26px 24px 0", padding: "20px", border: "1.5px dashed var(--c-rule)", borderRadius: 18, display: "flex", flexDirection: "column", gap: 6 }}>
          <span className="t-title" style={{ fontSize: 22 }}>no sips yet</span>
          <span className="t-meta" style={{ fontSize: 14, lineHeight: 1.5 }}>Be the first to log one here. Your drink starts this page, and it’ll say you found it.</span>
        </section>
      )}

      {!hasCoords && !place.google_place_id && <PinPlaceButton name={place.name} />}

      {hasCoords && (
        <div style={{ margin: "26px 24px 0" }}>
          <PlaceMapCard id={place.id} name={place.name} lat={Number(place.lat)} lng={Number(place.lng)} score={place.review_count > 0 && place.avg_score != null ? Number(place.avg_score) : null} />
        </div>
      )}

      {gridCups.length > 0 && (
        <>
          <SectionHeading aside={<span className="t-label">{friendCups.length > 0 ? "you & friends" : "everyone"}</span>}>
            {friendCups.length > 0 ? "friends' sips here" : "sips logged here"}
          </SectionHeading>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gridAutoRows: 124, gap: 6, padding: "0 12px" }}>
            {gridCups.map(r => <CupTile key={r.id} review={r} />)}
          </div>
        </>
      )}

      {menu.length > 0 && (
        <section style={{ padding: "34px 24px 0" }}>
          <h2 className="t-section" style={{ marginBottom: 6 }}>what to order</h2>
          {menu.map(m => (
            <div key={m.name} style={{ display: "flex", alignItems: "baseline", gap: 12, padding: "14px 0", borderBottom: "1px solid var(--c-rule)" }}>
              <span className="t-title" style={{ fontSize: 22 }}>{m.name}</span>
              <span aria-hidden="true" style={{ flexGrow: 1, borderBottom: "1px dotted var(--c-rule)", transform: "translateY(-4px)" }} />
              <span style={{ fontSize: 12, color: "var(--c-mid)", whiteSpace: "nowrap" }}>{m.cups} {m.cups === 1 ? "sip" : "sips"}</span>
              <span className="t-score" style={{ fontSize: 22, width: 40, textAlign: "right" }}>{formatScore(m.avg)}</span>
            </div>
          ))}
        </section>
      )}

      {toppings.length > 0 && (
        <section style={{ padding: "34px 24px 0" }}>
          <h2 className="t-section" style={{ marginBottom: 12 }}>toppings logged here</h2>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{toppings.map(t => <span key={t} className="taste">{t}</span>)}</div>
        </section>
      )}

      <div style={{ padding: "26px 24px 0" }}>
        <ClosedReport id={place.id} name={place.name} closed={!!place.closed} said={saidClosed} />
      </div>
    </AppShell>
  )
}
