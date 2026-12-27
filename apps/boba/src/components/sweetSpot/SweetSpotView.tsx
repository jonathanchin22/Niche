import type { ReactNode } from "react"
import Link from "next/link"
import { getFollowing, getFriendReviewsSince, getUserReviews } from "@niche/database"
import type { createServerSupabaseClient } from "@niche/auth/server"
import BackButton from "@/components/ui/BackButton"
import { SleepyPearl } from "@/components/ui/Doodles"
import { Avatar, PlusIcon } from "@/components/ui/Primitives"
import { APP_ID, formatScore, type Cup, type Person, type Profile } from "@/lib/boba"
import {
  SWEET_SPOT_MIN_SIPS, commonGround, friendPicks, iceShort, readSweetSpot,
  type Bucket, type IceStep, type SugarStep, type SweetSpot,
} from "@/lib/sweetSpot"

/** Enough history for a stable read without slowing the page. */
const SIPS_READ = 200

/**
 * Someone's sweet spot, read from their sips: the order that scores best for
 * them, how sugar and ice move their scores, the toppings worth keeping, and
 * (for your own) friends' best sips that fit it at shops you haven't tried.
 */
export default async function SweetSpotView({ supabase, viewerId, profile }: {
  supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>
  viewerId: string
  profile: Profile
}) {
  const isOwn = viewerId === profile.id
  const [page, mineForCompare, following] = await Promise.all([
    getUserReviews(supabase, { user_id: profile.id, app_id: APP_ID, limit: SIPS_READ }),
    isOwn ? Promise.resolve(null) : getUserReviews(supabase, { user_id: viewerId, app_id: APP_ID, limit: SIPS_READ }).catch(() => null),
    isOwn ? getFollowing(supabase, viewerId).catch(() => [] as Person[]) : Promise.resolve([] as Person[]),
  ])
  const sips = page.data.map(i => i.review).filter(Boolean) as Cup[]
  const spot = readSweetSpot(sips)

  const followingIds = (following as Person[]).map(p => p.id)
  const friendSips = isOwn && spot.ready && followingIds.length > 0
    ? (await getFriendReviewsSince(supabase, { user_id: viewerId, app_id: APP_ID, ids: followingIds, limit: 150 }).catch(() => [])) as Cup[]
    : []
  const picks = friendPicks(spot, friendSips, { triedPlaceIds: sips.map(s => s.place_id) })

  const mine = mineForCompare ? readSweetSpot(mineForCompare.data.map(i => i.review).filter(Boolean) as Cup[]) : null
  const shared = mine ? commonGround(mine, spot) : []

  const name = profile.display_name

  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "44px 1fr 44px", alignItems: "center", padding: "40px 6px 0" }}>
        <BackButton fallback={isOwn ? "/profile" : `/profile/${profile.username}`} />
        <span className="t-label" style={{ textAlign: "center" }}>sweet spot</span>
        <span />
      </div>

      <header style={{ padding: "14px 24px 0", display: "flex", flexDirection: "column", gap: 8 }}>
        <span className="t-label">
          {isOwn ? "your sweet spot" : `@${profile.username}`} · {spot.sips} {spot.sips === 1 ? "sip" : "sips"} read
        </span>
        <h1 className="t-display" style={{ fontSize: 44 }}>
          {isOwn ? <>how you take it<span className="bang">!</span></> : `how ${name} takes it`}
        </h1>
      </header>

      {!spot.ready ? (
        <NotReady spot={spot} isOwn={isOwn} name={name} />
      ) : (
        <>
          {spot.summary && (
            <p className="t-hand" style={{ fontSize: 27, padding: "16px 24px 0" }}>{spot.summary}</p>
          )}

          {spot.order && <OrderTicket order={spot.order} isOwn={isOwn} name={name} />}

          {!isOwn && mine && (
            <Section title="where you two meet">
              {!mine.ready ? (
                <Hint>Log {mine.toReady} more {mine.toReady === 1 ? "sip" : "sips"} and we’ll show where your tastes line up.</Hint>
              ) : shared.length === 0 ? (
                <Hint>Not much overlap yet — you take your boba differently. Worth swapping recommendations.</Hint>
              ) : (
                <ul style={{ listStyle: "none", padding: "0 24px", display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {shared.map(s => <li key={s} className="taste">{s}</li>)}
                </ul>
              )}
            </Section>
          )}

          <Section title="sugar" aside={spot.sugar.recorded > 0 ? `${spot.sugar.recorded} of ${spot.sips} sips` : undefined}>
            {spot.sugar.recorded === 0 ? (
              <Hint>{isOwn ? "Pick a sugar level when you log and you’ll see which one you score highest." : `${name} hasn’t logged sugar levels yet.`}</Hint>
            ) : (
              <>
                <LevelStrip
                  label="Average score by sugar level"
                  steps={spot.sugar.steps}
                  best={spot.sugar.best}
                  usual={spot.sugar.usual}
                  name={(k: SugarStep) => `${k}%`}
                />
                <Hint>{sugarRead(spot, isOwn)}</Hint>
              </>
            )}
          </Section>

          <Section title="ice" aside={spot.ice.recorded > 0 ? `${spot.ice.recorded} of ${spot.sips} sips` : undefined}>
            {spot.ice.recorded === 0 ? (
              <Hint>{isOwn ? "Pick an ice level when you log and it’ll show up here." : `${name} hasn’t logged ice levels yet.`}</Hint>
            ) : (
              <LevelStrip
                label="Average score by ice level"
                steps={spot.ice.steps}
                best={spot.ice.best}
                usual={spot.ice.usual}
                name={(k: IceStep) => (k === "no ice" ? "none" : k)}
              />
            )}
          </Section>

          <Section title="toppings">
            {spot.toppings.all.length === 0 ? (
              <Hint>{isOwn ? "No toppings logged yet — tap what’s in the cup when you log." : `${name} hasn’t logged toppings yet.`}</Hint>
            ) : spot.toppings.keepers.length === 0 && spot.toppings.skips.length === 0 ? (
              <>
                <ToppingRow items={spot.toppings.all.slice(0, 5)} />
                <Hint>No topping stands out yet — each needs two sips before we compare.</Hint>
              </>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, padding: "0 24px" }}>
                <ToppingColumn title="keepers" items={spot.toppings.keepers} empty="none stand out yet" />
                <ToppingColumn title="skip next time" items={spot.toppings.skips} empty="nothing to skip" />
              </div>
            )}
          </Section>

          {(spot.drinks.length > 0 || spot.goTo) && (
            <Section title={isOwn ? "what you order" : "what they order"}>
              <ul style={{ listStyle: "none", padding: "0 24px" }}>
                {spot.drinks.slice(0, 4).map(d => (
                  <li key={d.key} style={rowStyle}>
                    <span className="t-title" style={{ fontSize: 20, flexGrow: 1 }}>{d.key}</span>
                    <span className="t-meta" style={{ fontSize: 12 }}>{d.count} {d.count === 1 ? "sip" : "sips"}</span>
                    <span className="t-score" style={{ fontSize: 20, width: 40, textAlign: "right" }}>{formatScore(d.avg)}</span>
                  </li>
                ))}
                {spot.goTo && (
                  <li>
                    <Link href={`/place/${spot.goTo.id}`} style={rowStyle}>
                      <span style={{ flexGrow: 1, display: "flex", flexDirection: "column", gap: 2 }}>
                        <span className="t-label">go-to shop</span>
                        <span className="t-title" style={{ fontSize: 20 }}>{spot.goTo.name}</span>
                      </span>
                      <span className="t-meta" style={{ fontSize: 12 }}>{spot.goTo.count} sips</span>
                      <span className="t-score" style={{ fontSize: 20, width: 40, textAlign: "right" }}>{formatScore(spot.goTo.avg)}</span>
                    </Link>
                  </li>
                )}
              </ul>
            </Section>
          )}

          {isOwn && (
            <Section title="friends’ picks for you">
              {followingIds.length === 0 ? (
                <Hint>
                  Follow a few people and their best sips that fit your sweet spot will show up here.{" "}
                  <Link href="/friends" style={{ textDecoration: "underline", textUnderlineOffset: 3 }}>Find friends</Link>
                </Hint>
              ) : picks.length === 0 ? (
                <Hint>Nothing from friends fits yet — we look for their 8+ sips at shops you haven’t been to.</Hint>
              ) : (
                <ul style={{ listStyle: "none", padding: "0 24px", display: "flex", flexDirection: "column", gap: 10 }}>
                  {picks.map(p => <PickCard key={p.cup.id} cup={p.cup as Cup} reasons={p.reasons} />)}
                </ul>
              )}
            </Section>
          )}

          <p className="t-meta" style={{ fontSize: 12, padding: "28px 24px 0", lineHeight: 1.5 }}>
            Read from {isOwn ? "your" : `${name}’s`} own scores — nothing else. It sharpens with every sip.
          </p>
        </>
      )}
    </div>
  )
}

const rowStyle = { display: "flex", alignItems: "baseline", gap: 12, padding: "14px 0", borderBottom: "1px solid var(--c-rule)" } as const

function sugarRead(spot: SweetSpot, isOwn: boolean) {
  const { best, usual, nextToTry, steps } = spot.sugar
  const you = isOwn ? "you" : "they"
  const your = isOwn ? "your" : "their"
  const parts: string[] = []
  if (best != null && usual != null && best !== usual) {
    parts.push(`${isOwn ? "You" : "They"} order ${usual}% most, but ${your} ${best}% sips score higher.`)
  } else if (best != null) {
    const lift = steps.find(s => s.key === best)?.lift ?? 0
    parts.push(`${best}% is the sweet spot — ${lift.toFixed(1)} above ${your} average.`)
  } else if (usual != null) {
    parts.push(`Mostly ${usual}%. No level scores clearly higher yet.`)
  }
  if (nextToTry != null) parts.push(`${isOwn ? "You’ve" : "They’ve"} never tried ${nextToTry}% — it’s right next door${isOwn ? ", worth a go" : ""}.`)
  return parts.join(" ") || `Keep logging and ${you}’ll see a pattern.`
}

function Section({ title, aside, children }: { title: string; aside?: string; children: ReactNode }) {
  return (
    <section style={{ paddingTop: 30 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, padding: "0 24px 10px" }}>
        <h2 className="t-section">{title}</h2>
        {aside && <span className="t-label">{aside}</span>}
      </div>
      {children}
    </section>
  )
}

function Hint({ children }: { children: ReactNode }) {
  return <p className="t-meta" style={{ fontSize: 14, lineHeight: 1.5, padding: "8px 24px 0" }}>{children}</p>
}

/** The order we'd place for them, written up like a ticket stuck to the cup. */
function OrderTicket({ order, isOwn, name }: { order: NonNullable<SweetSpot["order"]>; isOwn: boolean; name: string }) {
  const lines = [
    ...(order.drink ? [`1 × ${order.drink}`] : []),
    ...(order.sugar != null ? [`${order.sugar}% sugar`] : []),
    ...(order.ice ? [iceShort(order.ice)] : []),
    ...order.toppings.map(t => `+ ${t}`),
  ]
  return (
    <figure style={{ margin: "22px 24px 0" }}>
      <div style={{
        background: "var(--c-paper)", border: "1.5px dashed var(--c-rule)", borderRadius: 14,
        padding: "16px 20px 18px", transform: "rotate(-1.2deg)", maxWidth: 300,
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", borderBottom: "1px dashed var(--c-rule)", paddingBottom: 8, marginBottom: 8 }}>
          <span className="t-label">order for</span>
          <span className="t-label" style={{ color: "var(--c-jade)" }}>{isOwn ? "you" : name}</span>
        </div>
        <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {lines.map(l => <li key={l} className="t-hand" style={{ fontSize: 26 }}>{l}</li>)}
        </ul>
      </div>
      <figcaption className="t-meta" style={{ fontSize: 12, marginTop: 10 }}>
        {isOwn ? "Your best-scoring sugar, ice, drink and toppings — read it at the counter." : `${name}’s best-scoring combination.`}
      </figcaption>
    </figure>
  )
}

/** One column per level; the bar fills with how often it's ordered, the number is the average score. */
function LevelStrip<K extends string | number>({ label, steps, best, usual, name }: {
  label: string
  steps: Bucket<K>[]
  best: K | null
  usual: K | null
  name: (k: K) => string
}) {
  const most = Math.max(1, ...steps.map(s => s.count))
  return (
    <ol aria-label={label} style={{ listStyle: "none", padding: "0 24px", margin: 0, display: "grid", gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))`, gap: 8 }}>
      {steps.map(s => {
        const isBest = best === s.key
        const isUsual = usual === s.key
        const tried = s.count > 0
        const tag = isBest ? "sweet spot" : isUsual ? "usual" : null
        return (
          <li key={String(s.key)} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, minWidth: 0 }}>
            <span className="sr-only">
              {name(s.key)}: {tried ? `${s.count} ${s.count === 1 ? "sip" : "sips"}, average ${formatScore(s.avg)}` : "never ordered"}{tag ? `, ${tag}` : ""}
            </span>
            <span aria-hidden="true" className="t-score" style={{ fontSize: 20, color: isBest ? "var(--c-jade)" : tried ? "var(--c-ink)" : "var(--c-subtle)" }}>
              {tried ? formatScore(s.avg) : "–"}
            </span>
            <span aria-hidden="true" style={{
              position: "relative", width: "100%", maxWidth: 46, height: 72, borderRadius: "6px 6px 14px 14px",
              border: `1.5px solid ${isBest ? "var(--c-jade)" : "var(--c-rule)"}`, background: "var(--c-paper)", overflow: "hidden",
            }}>
              <span style={{
                position: "absolute", left: 0, right: 0, bottom: 0, height: `${Math.round((s.count / most) * 100)}%`,
                background: isBest ? "var(--c-jade-soft)" : "var(--c-tint)",
              }} />
            </span>
            <span aria-hidden="true" style={{ fontSize: 12, fontWeight: 600, textAlign: "center" }}>{name(s.key)}</span>
            <span aria-hidden="true" className="t-meta" style={{ fontSize: 11, minHeight: 14, color: isBest ? "var(--c-jade-dark)" : undefined, fontWeight: isBest ? 600 : 400 }}>
              {tag ?? (tried ? `${s.count}×` : "")}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

function ToppingRow({ items }: { items: Bucket<string>[] }) {
  return (
    <ul style={{ listStyle: "none", padding: "0 24px", display: "flex", flexWrap: "wrap", gap: 6 }}>
      {items.map(t => <li key={t.key} className="tag">{t.key} · {t.count}×</li>)}
    </ul>
  )
}

function ToppingColumn({ title, items, empty }: { title: string; items: Bucket<string>[]; empty: string }) {
  return (
    <div style={{ minWidth: 0 }}>
      <h3 className="t-label" style={{ marginBottom: 6 }}>{title}</h3>
      {items.length === 0 ? (
        <p className="t-meta" style={{ fontSize: 13 }}>{empty}</p>
      ) : (
        <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {items.slice(0, 4).map(t => (
            <li key={t.key} style={{ display: "flex", alignItems: "baseline", gap: 8, padding: "8px 0", borderBottom: "1px solid var(--c-rule)" }}>
              <span className="t-title" style={{ fontSize: 18, flexGrow: 1, minWidth: 0, overflowWrap: "anywhere" }}>{t.key}</span>
              <span style={{ fontSize: 12, fontWeight: 600, color: t.lift >= 0 ? "var(--c-jade-dark)" : "var(--c-mid)" }}>
                <span aria-hidden="true">{t.lift >= 0 ? "+" : "−"}{Math.abs(t.lift).toFixed(1)}</span>
                <span className="sr-only">{Math.abs(t.lift).toFixed(1)} {t.lift >= 0 ? "above" : "below"} average over {t.count} sips</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function PickCard({ cup, reasons }: { cup: Cup; reasons: string[] }) {
  const who = cup.user ?? cup.profile
  const drink = cup.item_name ?? cup.category ?? "a sip"
  return (
    <li>
      <Link href={`/review/${cup.id}`} style={{
        display: "grid", gridTemplateColumns: "auto minmax(0, 1fr) auto", alignItems: "center", gap: 12,
        padding: 14, background: "var(--c-paper)", border: "1px solid var(--c-rule)", borderRadius: 18,
      }}>
        {who ? <Avatar user={who} size={36} /> : <span />}
        <span style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
          <span className="t-title" style={{ fontSize: 19 }}>{drink}</span>
          <span className="t-meta" style={{ fontSize: 12 }}>
            {who ? `${who.display_name} · ` : ""}{cup.place?.name ?? ""}
          </span>
          <span style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 2 }}>
            {reasons.map(r => <span key={r} className="taste" style={{ fontSize: 11, padding: "2px 8px" }}>{r}</span>)}
          </span>
        </span>
        <span className="t-score" style={{ fontSize: 26 }}>{formatScore(cup.score)}</span>
      </Link>
    </li>
  )
}

function NotReady({ spot, isOwn, name }: { spot: SweetSpot; isOwn: boolean; name: string }) {
  const done = SWEET_SPOT_MIN_SIPS - spot.toReady
  return (
    <section style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14, padding: "40px 40px 0", textAlign: "center" }}>
      <SleepyPearl size={120} />
      <h2 className="t-display" style={{ fontSize: 30, lineHeight: 1.05 }}>pearls still cooking</h2>
      <p className="t-meta" style={{ fontSize: 14, lineHeight: 1.5 }}>
        {isOwn
          ? <>Log {spot.toReady} more {spot.toReady === 1 ? "sip" : "sips"} — with sugar and ice — and we’ll find the order that scores best for you.</>
          : `${name} needs a few more sips before there’s a sweet spot to read.`}
      </p>
      <div
        role="progressbar"
        aria-label="Sips logged toward your sweet spot"
        aria-valuemin={0}
        aria-valuemax={SWEET_SPOT_MIN_SIPS}
        aria-valuenow={done}
        style={{ display: "flex", gap: 10 }}
      >
        {Array.from({ length: SWEET_SPOT_MIN_SIPS }, (_, i) => (
          <span key={i} aria-hidden="true" style={{
            width: 16, height: 16, borderRadius: 8,
            background: i < done ? "var(--c-ink)" : "transparent", border: "1.5px solid var(--c-ink)",
          }} />
        ))}
      </div>
      {isOwn && (
        <Link href="/log" className="btn btn-primary btn-sm" style={{ marginTop: 6 }}>
          <PlusIcon size={14} />log a boba
        </Link>
      )}
    </section>
  )
}
