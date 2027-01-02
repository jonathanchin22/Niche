import Link from "next/link"
import { notFound } from "next/navigation"
import { getServerSession } from "@niche/auth/server"
import { firstProgress, getFirstLog, getFirstReviewCount, getRankPosition, getReviewDetail } from "@niche/database"
import { PhotoSwiper } from "@niche/ui/review"
import AppShell from "@/components/ui/AppShell"
import { DrinkDoodle } from "@/components/ui/Doodles"
import { Avatar, Score } from "@/components/ui/Primitives"
import { APP_ID, placeLabel, tasteChips, timeAgo, type Cup, type CupComment } from "@/lib/boba"
import BackButton from "@/components/ui/BackButton"
import SafetyMenu from "@/components/safety/SafetyMenu"
import Logged from "./Logged"
import ReviewInteractions from "./ReviewInteractions"

export default async function ReviewPage({ params, searchParams }: { params: { id: string }; searchParams: { logged?: string } }) {
  const { supabase, user } = await getServerSession()
  if (!user) return null

  const review = await getReviewDetail(supabase, { review_id: params.id, user_id: user.id }).catch(() => null)
  if (!review) notFound()
  const r = review as Cup & { comments: CupComment[]; saved: boolean }
  const photos = r.image_urls ?? []
  const name = r.item_name ?? r.category ?? "a boba"
  const isOwn = r.user_id === user.id
  const [rank, firstLog] = await Promise.all([
    getRankPosition(supabase, { review_id: r.id, user_id: r.user_id, app_id: APP_ID }).catch(() => null),
    r.place ? getFirstLog(supabase, r.place.id).catch(() => null) : Promise.resolve(null),
  ])
  // This drink was the first one logged at its shop.
  const wasFirst = !!firstLog && firstLog.created_at === r.created_at && firstLog.username === r.user?.username
  const firsts = wasFirst && isOwn ? firstProgress(await getFirstReviewCount(supabase, { user_id: user.id, app_id: APP_ID }).catch(() => 0)) : null
  const rankHref = isOwn ? "/profile?tab=ranked" : `/profile/${r.user?.username}?tab=ranked`
  const chips = tasteChips(r)

  return (
    <AppShell nav={false}>
      <div style={{ position: "relative" }}>
        {photos.length > 0
          ? <PhotoSwiper photos={photos} alt={name} height={500} style={{ borderRadius: "0 0 28px 28px" }} />
          : (
            <div style={{ height: 360, display: "flex", alignItems: "center", justifyContent: "center", background: "var(--c-paper)", borderBottom: "1px solid var(--c-rule)", borderRadius: "0 0 28px 28px" }}>
              <DrinkDoodle category={r.category} itemName={r.item_name} size={200} />
            </div>
          )}
        <div style={{ position: "absolute", top: 52, left: 16 }}><BackButton /></div>
        {!isOwn && r.user?.username && (
          <div style={{ position: "absolute", top: 52, right: 16 }}><SafetyMenu viewerId={user.id} target={{ id: r.user_id, username: r.user.username }} reviewId={r.id} noun="sip" /></div>
        )}
      </div>

      {isOwn && searchParams.logged && <Logged position={rank?.position ?? null} total={rank?.total ?? 1} />}

      <section style={{ display: "flex", flexDirection: "column", gap: 16, padding: "24px 24px 0" }}>
        <Link href={r.user?.username ? `/profile/${r.user.username}` : "#"} style={{ display: "flex", alignItems: "center", gap: 10, alignSelf: "flex-start" }}>
          <Avatar user={r.user} />
          <span style={{ fontSize: 14, fontWeight: 500 }}>{r.user?.username}</span>
          <span className="t-label">· {timeAgo(r.created_at)}</span>
        </Link>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 22 }}>
          <h1 className="t-display" style={{ fontSize: name.length > 20 ? 40 : 50, overflowWrap: "anywhere" }}>{name}</h1>
          <Score value={r.score} size={44} />
        </div>
        {r.place && (
          <Link href={`/place/${r.place.id}`} className="t-meta" style={{ fontSize: 14, display: "inline-flex", gap: 8, alignItems: "center" }}>
            {placeLabel(r.place)} <span aria-hidden="true">›</span>
          </Link>
        )}
        {chips.length > 0 && (
          <div aria-label="Their order" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {chips.map(c => <span key={c} className="taste">{c}</span>)}
          </div>
        )}
        {rank && rank.total > 1 && (
          <Link href={rankHref} className="t-label" style={{ alignSelf: "flex-start", display: "inline-flex", alignItems: "center", gap: 6, color: "var(--c-jade)" }}>
            <span className="t-score" style={{ fontSize: 18, letterSpacing: 0, textTransform: "none" }}>#{rank.position}</span>
            {isOwn ? `of your ${rank.total} sips` : `of ${r.user?.username}’s ${rank.total} sips`} ›
          </Link>
        )}
        {wasFirst && (
          <Link href={isOwn ? "/explore?tab=first" : `/place/${r.place!.id}`} style={{ alignSelf: "stretch", display: "flex", flexDirection: "column", gap: 4, padding: "12px 14px", border: "1px dashed var(--c-rule)", borderRadius: 18 }}>
            <span className="t-label" style={{ color: "var(--c-jade)" }}>✦ first sip ever logged here</span>
            {firsts && (
              <span className="t-meta" style={{ fontSize: 13, lineHeight: 1.5 }}>
                {`You've been first at ${firsts.count} ${firsts.count === 1 ? "shop" : "shops"}`}
                {firsts.earned.length > 0 ? ` · ${firsts.earned[firsts.earned.length - 1]?.name} badge` : ""}
                {firsts.next ? ` · ${firsts.toNext} more for ${firsts.next.name} ›` : " · every badge collected"}
              </span>
            )}
          </Link>
        )}
        {r.note && <p className="t-hand" style={{ fontSize: 25, lineHeight: 1.2, marginTop: 6 }}>“{r.note}”</p>}
        {r.tags.length > 0 && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {r.tags.map((t: string) => <span key={t} className="tag">{t}</span>)}
          </div>
        )}
      </section>

      <ReviewInteractions
        reviewId={r.id}
        userId={user.id}
        isOwn={r.user_id === user.id}
        photos={photos}
        editable={{
          item_name: r.item_name ?? "", score: Number(r.score), note: r.note ?? null, tags: r.tags ?? [],
          place: r.place ? { name: r.place.name, address: "", city: r.place.city ?? "", state: r.place.state ?? "", country: "", lat: Number(r.place.lat ?? 0), lng: Number(r.place.lng ?? 0), google_place_id: r.place.google_place_id ?? null } : null,
          sugar: r.taste_attributes?.sugar_level ?? null, ice: r.taste_attributes?.ice_level ?? null, toppings: r.toppings ?? [],
        }}
        taste={r.taste_attributes ?? null}
        shareTitle={`${name} · ${placeLabel(r.place) || "boba!"}`}
        initialCheers={r.upvotes_count ?? 0}
        initialCheered={r.user_vote === 1}
        initialSaved={r.saved}
        initialComments={r.comments}
      />
    </AppShell>
  )
}
