import type { Metadata } from "next"
import Link from "next/link"
import { getServerSession } from "@niche/auth/server"
import { getFollowers, getFollowing } from "@niche/database"
import type { User } from "@niche/shared-types"
import AppShell from "@/components/ui/AppShell"
import BackButton from "@/components/ui/BackButton"
import FollowButton from "@/components/profile/FollowButton"
import { Avatar, PageTitle } from "@/components/ui/Primitives"

export const metadata: Metadata = { title: "following" }

type Person = Pick<User, "id" | "username" | "display_name" | "avatar_url">

/** Who you follow, and who follows you. */
export default async function FollowingPage({ searchParams }: { searchParams: { show?: string } }) {
  const { supabase, user } = await getServerSession()
  if (!user) return null
  const [following, followers]: Person[][] = await Promise.all([getFollowing(supabase, user.id), getFollowers(supabase, user.id)])
  const show = searchParams.show === "followers" ? "followers" : "following"
  const mine = new Set(following!.map(p => p.id))
  const people = [...(show === "followers" ? followers! : following!)].sort((a, b) => a.username.localeCompare(b.username))
  const tabs = [["following", following!.length], ["followers", followers!.length]] as const

  return (
    <AppShell>
      <div style={{ padding: "40px 12px 0", marginBottom: -36 }}><BackButton fallback="/profile" /></div>
      <PageTitle>{show}</PageTitle>
      <nav aria-label="Following and followers" style={{ display: "flex", gap: 8, padding: "18px 24px 6px" }}>
        {tabs.map(([key, n]) => (
          <Link key={key} href={key === "following" ? "/friends/following" : "/friends/following?show=followers"} replace
            aria-current={show === key ? "page" : undefined} className={`btn btn-sm ${show === key ? "btn-primary" : "btn-secondary"}`}>{n} {key === "followers" && n === 1 ? "follower" : key}</Link>
        ))}
      </nav>
      {people.length === 0
        ? (
          <div style={{ padding: "18px 24px 0", display: "grid", gap: 16, justifyItems: "start" }}>
            <p className="t-meta" style={{ fontSize: 15, lineHeight: 1.5 }}>{show === "followers" ? "No followers yet." : "You’re not following anyone yet."}</p>
            <Link href="/friends" className="btn btn-secondary btn-sm">find friends</Link>
          </div>
        )
        : (
          <ul aria-label={show} style={{ listStyle: "none", margin: 0, padding: "0 24px" }}>
            {people.map(p => (
              <li key={p.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 0", borderBottom: "1px solid var(--c-rule)" }}>
                <Link href={`/profile/${p.username}`} style={{ display: "flex", alignItems: "center", gap: 12, flexGrow: 1, minWidth: 0 }}>
                  <Avatar user={p} size={40} />
                  <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                    <span style={{ fontSize: 15, fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis" }}>{p.username}</span>
                    {p.display_name && p.display_name !== p.username && <span style={{ fontSize: 13, color: "var(--c-mid)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.display_name}</span>}
                  </span>
                </Link>
                <FollowButton targetId={p.id} initialFollowing={mine.has(p.id)} size="sm" followLabel={show === "followers" ? "follow back" : undefined} inList />
              </li>
            ))}
          </ul>
        )}
    </AppShell>
  )
}
