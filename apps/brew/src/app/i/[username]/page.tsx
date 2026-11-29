import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { getServerSession } from "@niche/auth/server"
import { getInvitePreview, getInviter, isFollowing } from "@niche/database"
import FollowButton from "@/components/profile/FollowButton"
import InviteButton from "@/components/invite/InviteButton"
import TrackOnce from "@/components/invite/TrackOnce"
import { Underline } from "@/components/ui/Doodles"
import { Avatar } from "@/components/ui/Primitives"
import { APP_ID, formatScore, placeLabel, type Cup } from "@/lib/brew"

type Params = { params: { username: string } }

function firstName(p: { display_name?: string | null; username: string }) {
  return p.display_name?.trim().split(/\s+/)[0] || p.username
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { supabase } = await getServerSession()
  const inviter = await getInviter(supabase, params.username)
  if (!inviter) return { title: "brew." }
  const title = `${firstName(inviter)} invited you to brew`
  const description = "Log every cup, keep your own ranked list, and see what your friends are drinking."
  return { title, description, openGraph: { title, description }, robots: { index: false } }
}

/**
 * A friend's personal invite link: who they are and a taste of their taste,
 * then one button. Readable signed out — that's who it's for.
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
    <main style={{ minHeight: "100svh", maxWidth: 430, margin: "0 auto", display: "flex", flexDirection: "column", padding: "28px 24px 32px" }}>
      <TrackOnce event="invite_opened" props={{ signed_in: !!user, self: isSelf }} />

      <header style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
        <span style={{ fontFamily: "var(--font-display)", fontStyle: "italic", fontSize: 26 }}>brew.</span>
        <span className="t-label" style={{ letterSpacing: "0.16em" }}>an invitation</span>
      </header>

      <section style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, padding: "44px 0 0", textAlign: "center" }}>
        <Avatar user={inviter} size={88} />
        <span className="t-label" style={{ letterSpacing: "0.14em", marginTop: 6 }}>from @{inviter.username}</span>
        <h1 className="t-display" style={{ fontSize: 44, lineHeight: 0.98 }}>
          {isSelf ? <>this is your<br />invite link.</> : <>{name} saved you<br />a seat at the bar.</>}
        </h1>
        <Underline width={170} />
        <p className="t-meta" style={{ fontSize: 14, lineHeight: 1.5, maxWidth: 320 }}>
          {cups > 0
            ? <>{cups} {cups === 1 ? "cup" : "cups"} logged across {cafes} {cafes === 1 ? "café" : "cafés"}, each one scored and ranked.</>
            : <>{isSelf ? "You haven't" : `${name} hasn't`} logged a cup yet — {isSelf ? "your first one makes this page worth opening." : "you could be the first friend on their page."}</>}
        </p>
      </section>

      {top.length > 0 && (
        <section aria-labelledby="invite-top" style={{ marginTop: 30 }}>
          <h2 id="invite-top" className="t-section" style={{ paddingBottom: 10, borderBottom: "1px solid var(--c-rule)" }}>
            {isSelf ? "your top" : `${name}’s top`} {top.length === 1 ? "cup" : top.length === 2 ? "two" : "three"}
          </h2>
          <ol style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {(top as Cup[]).map((r, i) => (
              <li key={r.id} style={{ display: "grid", gridTemplateColumns: "28px 1fr auto", alignItems: "baseline", gap: 12, padding: "14px 0", borderBottom: "1px solid var(--c-rule)" }}>
                <span className="t-label" aria-label={`number ${i + 1}`}>{String(i + 1).padStart(2, "0")}</span>
                <span style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
                  <span className="t-title" style={{ fontSize: 21 }}>{r.item_name ?? r.category ?? "a cup"}</span>
                  <span className="t-meta" style={{ fontSize: 13 }}>{placeLabel(r.place)}</span>
                </span>
                <span className="t-score" style={{ fontSize: 26 }}>{formatScore(r.score)}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: "auto", paddingTop: 34 }}>
        {!user && (
          <>
            {/* A plain link, not <Link>: prefetching it would set the invite cookie. */}
            <a href={`/i/${inviter.username}/join`} className="btn btn-primary">join brew with {name}</a>
            <p className="t-meta" style={{ fontSize: 12, textAlign: "center", lineHeight: 1.5 }}>
              Sign in or create an account — you’ll follow {name}, so your first page already has their cups on it. Unfollow any time.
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
              <Link href={`/profile/${inviter.username}`} className="btn btn-sm btn-secondary" style={{ padding: "0 18px" }}>see their cups</Link>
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
