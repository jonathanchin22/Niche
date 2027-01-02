import type { ReactNode } from "react"
import Link from "next/link"
import { getFollowing, getFriendReviewsSince, getUserReviews } from "@niche/database"
import type { createServerSupabaseClient } from "@niche/auth/server"
import BackButton from "@/components/ui/BackButton"
import { PourOver } from "@/components/ui/Doodles"
import { Avatar, PlusIcon } from "@/components/ui/Primitives"
import { APP_ID, formatScore, type Cup, type Person, type Profile } from "@/lib/brew"
import { PALATE_MIN_CUPS, readPalate, suggestFromFriends, type Palate } from "@/lib/palate"

/** Enough history for a stable read without slowing the page. */
const CUPS_READ = 200

/**
 * Someone's palate, read from their cups: the notes they reach for, their
 * drink and café, how they score, and (for your own) friends' best cups that
 * match it at cafés you haven't tried.
 */
export default async function PalateView({ supabase, viewerId, profile }: {
  supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>
  viewerId: string
  profile: Profile
}) {
  const isOwn = viewerId === profile.id
  const [page, following] = await Promise.all([
    getUserReviews(supabase, { user_id: profile.id, app_id: APP_ID, limit: CUPS_READ }),
    isOwn ? getFollowing(supabase, viewerId).catch(() => [] as Person[]) : Promise.resolve([] as Person[]),
  ])
  const cups = page.data.map(i => i.review).filter(Boolean) as Cup[]
  const palate = readPalate(cups)

  const followingIds = (following as Person[]).map(p => p.id)
  const friendCups = isOwn && palate.ready && followingIds.length > 0
    ? (await getFriendReviewsSince(supabase, { user_id: viewerId, app_id: APP_ID, ids: followingIds, limit: 120 }).catch(() => [])) as Cup[]
    : []
  const suggestions = suggestFromFriends(palate, friendCups, { triedPlaceIds: cups.map(c => c.place_id) })

  const you = isOwn ? "you" : profile.display_name
  const your = isOwn ? "your" : "their"

  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "44px 1fr 44px", alignItems: "center", padding: "40px 6px 0" }}>
        <BackButton fallback={isOwn ? "/profile" : `/profile/${profile.username}`} />
        <span className="t-label" style={{ textAlign: "center" }}>palate</span>
        <span />
      </div>

      <header style={{ padding: "18px 24px 0", display: "flex", flexDirection: "column", gap: 10 }}>
        <span className="t-label" style={{ letterSpacing: "0.16em" }}>
          {isOwn ? "your palate" : `@${profile.username}`} · {palate.cups} {palate.cups === 1 ? "cup" : "cups"} read
        </span>
        <h1 className="t-display" style={{ fontSize: 46 }}>{isOwn ? "what you taste" : `${profile.display_name}’s palate`}</h1>
      </header>

      {!palate.ready ? (
        <NotReady palate={palate} isOwn={isOwn} name={profile.display_name} />
      ) : (
        <>
          {palate.summary && (
            <p className="t-display" style={{ fontSize: 30, lineHeight: 1.12, fontStyle: "italic", padding: "22px 24px 0" }}>
              {palate.summary}
            </p>
          )}

          <Section title={isOwn ? "notes you reach for" : `notes ${you} reaches for`}>
            {palate.notes.length === 0 ? (
              <Hint>
                {isOwn
                  ? <>No tasting notes yet. Tap what you taste — <em>bright</em>, <em>nutty</em>, <em>syrupy</em> — when you log, and they’ll gather here.</>
                  : `${profile.display_name} hasn’t tagged any tasting notes yet.`}
              </Hint>
            ) : (
              <>
                <ul style={{ listStyle: "none", padding: "0 24px", display: "flex", flexDirection: "column" }}>
                  {palate.notes.slice(0, 6).map(n => (
                    <li key={n.note} style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: "6px 12px", padding: "12px 0", borderBottom: "1px solid var(--c-rule)" }}>
                      <span className="t-title" style={{ fontSize: 21 }}>{n.note}</span>
                      <span className="t-label" style={{ alignSelf: "center" }}>{n.count} {n.count === 1 ? "cup" : "cups"} · avg {formatScore(n.avg)}</span>
                      <span aria-hidden="true" style={{ gridColumn: "1 / -1", height: 3, background: "var(--c-tint)", borderRadius: 2 }}>
                        <span style={{ display: "block", height: "100%", width: `${Math.max(6, Math.round(n.share * 100))}%`, background: "var(--c-ink)", borderRadius: 2 }} />
                      </span>
                    </li>
                  ))}
                </ul>
                {palate.standout && (
                  <p className="t-hand" style={{ fontSize: 24, padding: "16px 24px 0" }}>
                    when it’s {palate.standout.note}, {you} score{isOwn ? "" : "s"} it {formatScore(Math.abs(palate.standout.lift))} higher.
                  </p>
                )}
                {isOwn && palate.taggedShare < 0.5 && (
                  <Hint>Only {Math.round(palate.taggedShare * 100)}% of your cups have notes. Tag a few more and this gets sharper.</Hint>
                )}
              </>
            )}
          </Section>

          {palate.drinks.length > 0 && (
            <Section title={`${your} drinks`}>
              <ul style={{ listStyle: "none", padding: "0 24px" }}>
                {palate.drinks.slice(0, 5).map(d => (
                  <li key={d.drink} style={{ display: "flex", alignItems: "baseline", gap: 12, padding: "14px 0", borderBottom: "1px solid var(--c-rule)" }}>
                    <span style={{ flexGrow: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
                      <span className="t-title" style={{ fontSize: 21 }}>{d.drink}</span>
                      {palate.drink?.drink === d.drink && <span className="t-label">{your} drink</span>}
                    </span>
                    <span style={{ fontSize: 12, color: "var(--c-mid)" }}>{d.count} {d.count === 1 ? "cup" : "cups"}</span>
                    <span className="t-score" style={{ fontSize: 22, width: 40, textAlign: "right" }}>{formatScore(d.avg)}</span>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {palate.cafes.length > 0 && (
            <Section title={`${your} cafés`}>
              <ul style={{ listStyle: "none", padding: "0 24px" }}>
                {palate.cafes.slice(0, 3).map(c => (
                  <li key={c.id}>
                    <Link href={`/place/${c.id}`} style={{ display: "flex", alignItems: "baseline", gap: 12, padding: "14px 0", borderBottom: "1px solid var(--c-rule)" }}>
                      <span className="t-title" style={{ fontSize: 21, flexGrow: 1, minWidth: 0 }}>{c.name}</span>
                      <span style={{ fontSize: 12, color: "var(--c-mid)" }}>{c.count} {c.count === 1 ? "cup" : "cups"}</span>
                      <span className="t-score" style={{ fontSize: 22, width: 40, textAlign: "right" }}>{formatScore(c.avg)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <Section title={isOwn ? "how you score" : `how ${you} scores`}>
            <div style={{ padding: "0 24px", display: "flex", flexDirection: "column", gap: 10 }}>
              <p style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
                <span className="t-score" style={{ fontSize: 52 }}>{formatScore(palate.scale.avg)}</span>
                <span className="t-meta">average · most cups land {formatScore(palate.scale.low)}–{formatScore(palate.scale.high)}</span>
              </p>
              <p style={{ fontSize: 15, lineHeight: 1.5 }}>{scaleLine(palate, isOwn)}</p>
              {palate.home && (
                <p className="t-meta" style={{ lineHeight: 1.5 }}>
                  {isOwn ? "Your" : "Their"} home brews average {formatScore(palate.home.homeAvg)}, against {formatScore(palate.home.cafeAvg)} at cafés.
                </p>
              )}
            </div>
          </Section>

          {isOwn && (
            <Section title="friends think you’d like">
              {suggestions.length > 0 ? (
                <ul style={{ listStyle: "none", padding: "0 24px" }}>
                  {suggestions.map(({ cup, reason }) => {
                    const by = cup.user ?? cup.profile
                    return (
                      <li key={cup.id}>
                        <Link href={`/review/${cup.id}`} style={{ display: "grid", gridTemplateColumns: "32px minmax(0, 1fr) auto", alignItems: "center", gap: 12, padding: "14px 0", borderBottom: "1px solid var(--c-rule)" }}>
                          <Avatar user={by} size={32} />
                          <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                            <span className="t-title" style={{ fontSize: 20 }}>{cup.item_name ?? cup.category ?? "a cup"}</span>
                            <span className="t-meta" style={{ fontSize: 12 }}>
                              {by?.display_name ?? by?.username ?? "a friend"} at {cup.place?.name ?? "a café"} · {reason}
                            </span>
                          </span>
                          <span className="t-score" style={{ fontSize: 22 }}>{formatScore(cup.score)}</span>
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              ) : followingIds.length === 0 ? (
                <Hint>
                  Follow a few friends and their best cups that match your palate land here.{" "}
                  <Link href="/friends" style={{ textDecoration: "underline", textUnderlineOffset: 3 }}>find friends</Link>
                </Hint>
              ) : (
                <Hint>Nothing from friends matches yet. When they log a great cup somewhere you haven’t been, it’ll show up here.</Hint>
              )}
            </Section>
          )}
        </>
      )}
    </div>
  )
}

function scaleLine(palate: Palate, isOwn: boolean) {
  const subject = isOwn ? "You’re" : "They’re"
  const from = isOwn ? "from you" : "from them"
  if (palate.scale.style === "generous") return `${subject} a generous scorer: an 8 ${from} is a good cup, not a great one.`
  if (palate.scale.style === "tough") return `${subject} a tough marker: anything over 7 ${from} is a real recommendation.`
  return `${subject} an even-handed scorer, so a 9 ${from} means something.`
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section style={{ paddingTop: 30 }}>
      <h2 className="t-section" style={{ padding: "0 24px 10px" }}>{title}</h2>
      {children}
    </section>
  )
}

function Hint({ children }: { children: ReactNode }) {
  return <p className="t-meta" style={{ padding: "12px 24px 0", fontSize: 14, lineHeight: 1.5 }}>{children}</p>
}

function NotReady({ palate, isOwn, name }: { palate: Palate; isOwn: boolean; name: string }) {
  return (
    <section style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14, padding: "36px 40px 0", textAlign: "center" }}>
      <PourOver size={120} />
      <h2 className="t-display" style={{ fontSize: 32, lineHeight: 1.05 }}>still steeping</h2>
      <div role="img" aria-label={`${palate.cups} of ${PALATE_MIN_CUPS} cups logged`} style={{ display: "flex", gap: 8 }}>
        {Array.from({ length: PALATE_MIN_CUPS }, (_, i) => (
          <span key={i} style={{ width: 12, height: 12, borderRadius: 6, border: "1px solid var(--c-ink)", background: i < palate.cups ? "var(--c-ink)" : "transparent" }} />
        ))}
      </div>
      <p className="t-meta" style={{ fontSize: 14, lineHeight: 1.5 }}>
        {isOwn
          ? `Log ${palate.toReady} more ${palate.toReady === 1 ? "cup" : "cups"} and your palate appears: the notes you reach for, your drink, your café, and how you score.`
          : `${name} needs a few more cups before there’s a palate to read.`}
      </p>
      {isOwn && (
        <Link href="/log" className="btn btn-secondary btn-sm" style={{ marginTop: 4 }}>
          <PlusIcon size={14} />log a cup
        </Link>
      )}
    </section>
  )
}
