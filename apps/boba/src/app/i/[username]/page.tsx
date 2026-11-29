import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { getServerSession } from "@niche/auth/server"
import { getInvitePreview, getInviter, isFollowing } from "@niche/database"
import { Wordmark } from "@/components/home/Cover"
import FollowButton from "@/components/profile/FollowButton"
import InviteButton from "@/components/invite/InviteButton"
import TrackOnce from "@/components/invite/TrackOnce"
import { BobaCup } from "@/components/ui/Doodles"
import { Avatar } from "@/components/ui/Primitives"
import { APP_ID, formatScore, placeLabel, tasteChips, type Cup } from "@/lib/boba"

type Params = { params: { username: string } }

function firstName(p: { display_name?: string | null; username: string }) {
  return p.display_name?.trim().split(/\s+/)[0] || p.username
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { supabase } = await getServerSession()
  const inviter = await getInviter(supabase, params.username)
  if (!inviter) return { title: "boba!" }
  const title = `${firstName(inviter)} invited you to boba!`
  const description = "Rate every order, build your own ranked list, and see what your friends are sipping."
  return { title, description, openGraph: { title, description }, robots: { index: false } }
}

/**
 * A friend's personal invite link: who they are and their go-to orders, then
 * one button. Readable signed out — that's who it's for.
 */
export default async function InvitePage({ params }: Params) {
  const { supabase, user } = await getServerSession()
  const preview = await getInvitePreview(supabase, { username: params.username, app_id: APP_ID })
  if (!preview) notFound()

  const { inviter, cups, cafes, top } = preview
  const name = firstName(inviter)
  const isSelf = user?.id === inviter.id
  const follows = user && !isSelf ? await isFollowing(supabase, { follower_id: user.id, following_id: inviter.id }) : false

  return (
    <main style={{ minHeight: "100svh", maxWidth: 430, margin: "0 auto", display: "flex", flexDirection: "column", padding: "24px 20px 32px" }}>
      <TrackOnce event="invite_opened" props={{ signed_in: !!user, self: isSelf }} />

      <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 4px" }}>
        <Wordmark />
        <span className="t-label">you’re invited</span>
      </header>

      <section style={{ position: "relative", marginTop: 26, padding: "28px 20px 24px", borderRadius: 28, background: "var(--c-jade-soft)", display: "flex", flexDirection: "column", alignItems: "center", gap: 8, textAlign: "center" }}>
        <div style={{ position: "relative" }}>
          <Avatar user={inviter} size={84} />
          <span aria-hidden="true" style={{ position: "absolute", right: -30, bottom: -8 }}><BobaCup size={52} /></span>
        </div>
        <span className="t-hand" style={{ fontSize: 24, color: "var(--c-jade)", marginTop: 8 }}>
          {isSelf ? "your invite link" : `@${inviter.username} says hi!`}
        </span>
        <h1 className="t-display" style={{ fontSize: 38, lineHeight: 1.02 }}>
          {isSelf ? <>send this to your<br />boba buddy.</> : <>come rank boba<br />with {name}.</>}
        </h1>
        <p className="t-meta" style={{ fontSize: 14, lineHeight: 1.5, maxWidth: 300 }}>
          {cups > 0
            ? <>{cups} {cups === 1 ? "drink" : "drinks"} rated at {cafes} {cafes === 1 ? "shop" : "shops"} so far — sugar, ice and pearls included.</>
            : <>{isSelf ? "You haven’t" : `${name} hasn’t`} rated a drink yet. {isSelf ? "Log one so friends have something to see." : "You could beat them to it."}</>}
        </p>
      </section>

      {top.length > 0 && (
        <section aria-labelledby="invite-top" style={{ marginTop: 26 }}>
          <h2 id="invite-top" className="t-section" style={{ padding: "0 4px 12px" }}>
            {isSelf ? "your" : `${name}’s`} go-to {top.length === 1 ? "order" : "orders"}
          </h2>
          <ol style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 10 }}>
            {(top as Cup[]).map((r, i) => {
              const chips = tasteChips(r).slice(0, 3)
              return (
                <li key={r.id} style={{ display: "grid", gridTemplateColumns: "34px 1fr auto", alignItems: "center", gap: 12, padding: "14px 16px", borderRadius: 20, background: "var(--c-paper)", border: "1px solid var(--c-rule)" }}>
                  <span aria-label={`number ${i + 1}`} style={{ width: 34, height: 34, borderRadius: 17, display: "flex", alignItems: "center", justifyContent: "center", background: i === 0 ? "var(--c-jade)" : "var(--c-tint)", color: i === 0 ? "#fff" : "var(--c-ink)", fontWeight: 600, fontSize: 14 }}>
                    {i + 1}
                  </span>
                  <span style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
                    <span className="t-title" style={{ fontSize: 19 }}>{r.item_name ?? r.category ?? "a drink"}</span>
                    <span className="t-meta" style={{ fontSize: 13 }}>{placeLabel(r.place)}</span>
                    {chips.length > 0 && <span style={{ fontSize: 12, color: "var(--c-mid)" }}>{chips.join(" · ")}</span>}
                  </span>
                  <span className="t-score" style={{ fontSize: 24 }}>{formatScore(r.score)}</span>
                </li>
              )
            })}
          </ol>
        </section>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: "auto", paddingTop: 30 }}>
        {!user && (
          <>
            {/* A plain link, not <Link>: prefetching it would set the invite cookie. */}
            <a href={`/i/${inviter.username}/join`} className="btn btn-primary">join boba with {name}</a>
            <p className="t-meta" style={{ fontSize: 12, textAlign: "center", lineHeight: 1.5 }}>
              Sign in or make an account — you’ll follow {name}, so their drinks are waiting on your first page. Unfollow any time.
            </p>
          </>
        )}

        {user && isSelf && (
          <>
            <InviteButton username={inviter.username} label="share your link" showLink />
            <Link href="/" className="btn btn-secondary">back to your feed</Link>
          </>
        )}

        {user && !isSelf && (
          <>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12 }}>
              <FollowButton targetId={inviter.id} initialFollowing={follows} />
              <Link href={`/profile/${inviter.username}`} className="btn btn-sm btn-secondary" style={{ padding: "0 18px" }}>see their drinks</Link>
            </div>
            <Link href="/" className="t-meta" style={{ textAlign: "center", height: 44, display: "flex", alignItems: "center", justifyContent: "center", textDecoration: "underline", textUnderlineOffset: 3 }}>
              back to your feed
            </Link>
          </>
        )}
      </div>
    </main>
  )
}
