import Link from "next/link"
import { Avatar } from "@/components/ui/Primitives"
import TrackOnce from "./TrackOnce"

/** The moment after joining from an invite: who you now follow, and what that gets you. */
export function InvitedNote({ inviter, hasCups }: {
  inviter: { id: string; username: string; display_name: string; avatar_url: string | null }
  /** Whether their drinks are already on this page. */
  hasCups: boolean
}) {
  const name = inviter.display_name?.trim().split(/\s+/)[0] || inviter.username
  return (
    <aside role="status" style={{ display: "flex", alignItems: "center", gap: 12, margin: "4px 12px 18px", padding: "14px 16px", background: "var(--c-jade-soft)", borderRadius: 22 }}>
      <TrackOnce event="invite_accepted" />
      <Avatar user={inviter} size={42} />
      <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
        <span className="t-hand" style={{ fontSize: 21, color: "var(--c-jade)", lineHeight: 1.1 }}>you’re following @{inviter.username}!</span>
        <span style={{ fontSize: 14, lineHeight: 1.4 }}>
          {hasCups
            ? <>{name}’s drinks are on your page now. Cheer one, then <Link href="/log" style={{ textDecoration: "underline", textUnderlineOffset: 3 }}>rate your own</Link>.</>
            : <>When {name} rates a drink it shows up here. Kick things off with <Link href="/log" style={{ textDecoration: "underline", textUnderlineOffset: 3 }}>your first boba</Link>.</>}
        </span>
      </span>
    </aside>
  )
}
